// The server half of the grids' search: a space parses Tilde's tracing search language
// (spaces/shared/query.ts) into conditions; this applies them, with the free text, the
// status filter, the project scope, sorting, facet counts and a keyset cursor, as SQL over a
// grid's table (grids.ts). Column names come from each grid's allowlist and every value is a
// parameter, so the query text never carries caller input.
//
// A page is an indexed lookup: free text is a `tsvector` match on the row's `search` text (each
// word a prefix), the default sorts have a btree with the row id, and the cursor is the last
// row's sort value and id compared as a row (`(sort, id) < ($1, $2)`), never an OFFSET or an OR.
import { z } from "zod";
import type { LakeReadCtx } from "@trytilde/ontology";

export const Operator = z.enum(["contains", "does not contain", "=", "any of", "none of", "starts with", "ends with", ">", ">=", "<", "<="]);

export const GridQuery = z.object({
  text: z.string().max(8192).default(""),
  conditions: z.array(z.object({ column: z.string(), operator: Operator, values: z.array(z.string().max(1000)).min(1).max(50) })).max(40).default([]),
  /** A status (threads) or state (issues, pull requests); empty for every status. */
  filter: z.string().max(64).default(""),
  sort: z.object({ id: z.string(), desc: z.boolean() }),
  cursor: z.string().max(4096).default(""),
  pageSize: z.number().int().min(1).max(500).default(100),
  /** The repositories (names) of the project the grid is scoped to: a scope, not a search. */
  repos: z.array(z.string()).max(200).optional(),
});
export type GridQuery = z.infer<typeof GridQuery>;

export const page = <T extends z.ZodType>(row: T) =>
  z.object({ rows: z.array(row), nextCursor: z.string(), facets: z.record(z.string(), z.number()), total: z.number().int() });

type Kind = "text" | "enum" | "number" | "time";
export type Grid = {
  /** The grid's table (`lake.grids.<name>`). */
  table: string;
  /** The SELECT list turning the table's columns into the row's fields. */
  select: string;
  /** Row field -> its column and kind; conditions and sorting may name only these. `nullable` columns sort as their kind's zero. */
  columns: Record<string, { column: string; kind: Kind; nullable?: boolean }>;
  /** The field the status filter and facets count. */
  status: string;
  /** Rows listed when nothing narrows the search (threads: top-level only); a search reaches every row. */
  scope?: string;
};

const cast = { text: "text", enum: "text", number: "double precision", time: "timestamptz" } as const;
const zero = { text: "''", enum: "''", number: "0", time: "TIMESTAMPTZ 'epoch'" } as const;

/** Each word of the search as a prefix, all required: `stitch ref` -> `stitch:* & ref:*`. */
const prefixQuery = (text: string) => (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).map((word) => `${word}:*`).join(" & ");

/** The WHERE clause for a query (without the status filter and the cursor) and its parameters. */
export function where(grid: Grid, q: GridQuery) {
  const params: (string | number)[] = [];
  const p = (value: string | number) => {
    params.push(value);
    return `$${params.length}`;
  };
  const text = (column: string) => `lower(coalesce(${column}::text, ''))`;
  const clauses: string[] = [];
  const words = prefixQuery(q.text);
  const narrowed = !!(words || q.conditions.length || q.filter);
  if (!narrowed && grid.scope) clauses.push(grid.scope);
  // An empty list is no scope: a repeated field arrives empty when the caller sent none.
  if (q.repos?.length) clauses.push(`repo IN (${q.repos.map(p).join(", ")})`);
  if (words) clauses.push(`to_tsvector('simple', search) @@ to_tsquery('simple', ${p(words)})`);
  for (const c of q.conditions) {
    const field = grid.columns[c.column];
    if (!field) throw new Error(`unknown column ${c.column}`);
    const [first] = c.values;
    if (field.kind === "number" && [">", ">=", "<", "<=", "="].includes(c.operator)) {
      const n = Number(first);
      if (!Number.isFinite(n)) throw new Error(`${c.column} needs a number`);
      clauses.push(`${field.column} ${c.operator} ${p(n)}`);
      continue;
    }
    const lowered = c.values.map((v) => v.toLowerCase());
    const column = text(field.column);
    switch (c.operator) {
      case "contains":
        clauses.push(`strpos(${column}, ${p(lowered[0])}) > 0`);
        break;
      case "does not contain":
        clauses.push(`strpos(${column}, ${p(lowered[0])}) = 0`);
        break;
      case "starts with":
        clauses.push(`starts_with(${column}, ${p(lowered[0])})`);
        break;
      case "ends with":
        clauses.push(`right(${column}, length(${p(lowered[0])})) = ${p(lowered[0])}`);
        break;
      case "any of":
        clauses.push(`${column} IN (${lowered.map(p).join(", ")})`);
        break;
      case "none of":
        clauses.push(`${column} NOT IN (${lowered.map(p).join(", ")})`);
        break;
      case "=":
        clauses.push(`${column} = ${p(lowered[0])}`);
        break;
      default:
        throw new Error(`${c.operator} compares numbers; ${c.column} is not one`);
    }
  }
  return { sql: clauses.length ? clauses.join(" AND ") : "true", params, p };
}

/** One page of a grid, the facet counts of the search alone, and the total under the filter. */
export async function gridPage<R>(ctx: LakeReadCtx, grid: Grid, q: GridQuery) {
  const sort = grid.columns[q.sort.id];
  if (!sort) throw new Error(`cannot sort by ${q.sort.id}`);
  const w = where(grid, q);
  const facetRows = await ctx.lake.query<{ value: string; n: number }>(
    `SELECT ${grid.columns[grid.status].column} AS value, count(*) AS n FROM ${grid.table} WHERE ${w.sql} GROUP BY 1`,
    ...w.params,
  );
  const facets = Object.fromEntries(facetRows.map((f) => [f.value, Number(f.n)]));

  // Text sorts byte-wise (as the grids always did), whatever the database's collation.
  const key = `${sort.nullable ? `coalesce(${sort.column}, ${zero[sort.kind]})` : sort.column}${sort.kind === "text" || sort.kind === "enum" ? ' COLLATE "C"' : ""}`;
  const direction = q.sort.desc ? "DESC" : "ASC";
  const clauses = [w.sql];
  if (q.filter) clauses.push(`${grid.columns[grid.status].column} = ${w.p(q.filter)}`);
  if (q.cursor) {
    let after: unknown;
    try {
      after = JSON.parse(decodeURIComponent(atob(q.cursor)));
    } catch {
      after = null;
    }
    if (!Array.isArray(after) || after.length !== 2 || typeof after[0] !== "string" || typeof after[1] !== "string") throw new Error("invalid cursor");
    clauses.push(`(${key}, id) ${q.sort.desc ? "<" : ">"} (${w.p(after[0])}::${cast[sort.kind]}, ${w.p(after[1])})`);
  }
  const rows = await ctx.lake.query<R & { id: string; sortKey: string }>(
    `SELECT ${grid.select}, (${key})::text AS "sortKey" FROM ${grid.table}
     WHERE ${clauses.join(" AND ")}
     ORDER BY ${key} ${direction}, id ${direction}
     LIMIT ${q.pageSize + 1}`,
    ...w.params,
  );
  const total = q.filter ? (facets[q.filter] ?? 0) : Object.values(facets).reduce((a, b) => a + b, 0);
  const shown = rows.slice(0, q.pageSize);
  const last = shown.at(-1);
  const nextCursor = rows.length > q.pageSize && last ? btoa(encodeURIComponent(JSON.stringify([last.sortKey, last.id]))) : "";
  return { rows: shown.map(({ sortKey: _, ...row }) => row as unknown as R), nextCursor, facets, total };
}
