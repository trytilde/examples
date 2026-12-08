// Model helpers shared by every file: current state from raw streams, and the shapes of
// incremental and cell table this ontology uses.
//
// The SQL is PostgreSQL's (`storage: "postgres"`, the factory's only store): relations are named
// unqualified, `DISTINCT ON` picks "the newest per key", `jsonb_array_elements` reads JSON
// lists, `\y` is a word boundary in a regular expression (`\b` is a backspace there), every
// `changes()` gets an alias and every branch lists its columns.
import { type ModelIndex, model, type ModelSqlCtx, type Prop, type SourceDef, sql, type Sql, t, tests } from "@trytilde/ontology";

// deno-lint-ignore no-explicit-any
export type Columns = Record<string, Prop<any, boolean, boolean>>;

export const raw = (text: string): Sql => ({ sql: text });

/** AWS's JSON APIs give times as epoch seconds (`1767225600.0`), as ducktail's CloudWatch poller stores them. */
export const awsTime = (expr: string) => `to_timestamp((${expr})::double precision)`;

/** A timestamp as the handlers answer it: RFC 3339 UTC to the second. */
export const isoTime = (expr: string) => `to_char((${expr}) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;

/** The elements of a JSON list of strings, in order (`FROM x, ${texts("x.payload->'tags'")} AS e`: `e.value`, `e.ordinality`). */
export const texts = (list: string) => `jsonb_array_elements_text((${list})::jsonb) WITH ORDINALITY`;
/** The elements of a JSON list of objects, in order. */
export const elements = (list: string) => `jsonb_array_elements((${list})::jsonb) WITH ORDINALITY`;

/** One raw stream feeding `latest`: SQL over its rows (`payload`, the envelope columns). */
export type LatestInput = {
  source: SourceDef;
  /** The object's key; rows where it is NULL are skipped. */
  key: string;
  /** The object's own update time, where the payload has one (else the ingest time decides). */
  ord?: string;
  /** The object as the models read it (default: the whole payload). */
  payload?: string;
  /** True for a delivery that removes the object. */
  deleted?: string;
};

/**
 * The current state of an object that a poller and a webhook both report (Linear and Sentry
 * issues), from their raw streams (a source's stream is one stream's current state; this is
 * two). The newest row per key wins: by the object's own update time, then by when ducktail
 * ingested it, so a redelivered or late older event never replaces a newer one; a removal
 * deletes the row. Columns: `key`, `ord`, `seen`, `pos`, `payload`.
 */
export function latest(spec: { name: string; inputs: LatestInput[]; description: string }) {
  const pick = (input: LatestInput, from: Sql) =>
    `SELECT ${input.key} AS key, ${input.ord ?? "NULL::timestamptz"} AS ord, _ingested_at AS seen, _pos AS pos,
       ${input.payload ?? "payload"} AS payload, ${input.deleted ?? "false"} AS gone
FROM ${from.sql} AS delivery WHERE ${input.key} IS NOT NULL`;
  const union = (from: (s: SourceDef) => Sql) => spec.inputs.map((i) => pick(i, from(i.source))).join("\nUNION ALL\n");
  const newest = "ORDER BY key, ord DESC NULLS LAST, seen DESC, pos DESC";
  return model({
    type: "model",
    name: spec.name,
    schema: "current",
    materialization: "incremental",
    uniqueKey: "key",
    incrementalStrategy: "delete+insert",
    description: spec.description,
    tests: [tests.notNull("key"), tests.unique("key")],
    sql: ({ src: from, changes, isIncremental, self }) =>
      isIncremental
        ? sql`WITH fresh AS (${raw(union(changes))})
SELECT key, ord, seen, pos, payload, gone AS _deleted FROM (
    SELECT DISTINCT ON (key) * FROM (
        SELECT * FROM fresh
        UNION ALL
        SELECT key, ord, seen, pos, payload, false AS gone FROM ${self} WHERE key IN (SELECT key FROM fresh)
    ) both_ages ${raw(newest)}
) newest`
        : sql`SELECT key, ord, seen, pos, payload FROM (
    SELECT DISTINCT ON (key) * FROM (${raw(union(from))}) every_row ${raw(newest)}
) newest WHERE NOT gone`,
  });
}

/** The current state of one keyed raw stream, as `latest` gives it. `key` is ducktail's `_key` as text (JSON). */
export const current = (from: SourceDef, name: string) =>
  latest({ name, description: `Current state of ${from.pipeline}.${from.stream}`, inputs: [{ source: from, key: "_key::text" }] });

/**
 * A small incremental table recomputed from its upstreams' full state on every run, writing
 * only the rows that differ from what it holds (and deleting the ones that disappeared), so
 * `changes()` over it stays as small as the real change. `ref` takes a model or an object type
 * (its table: one row per key, a column per property id, owned values included).
 */
export function diffedTable<C extends Columns>(spec: {
  name: string;
  schema: string;
  key: string;
  columns: C;
  body: (ctx: { ref: ModelSqlCtx["ref"] }) => Sql;
  /**
   * A query giving a row when this run must recompute (its upstreams' `changes`); without one,
   * every run does. An expensive table over a snapshot recomputes only when the snapshot moves.
   */
  gate?: (ctx: { ref: ModelSqlCtx["ref"]; changes: ModelSqlCtx["changes"] }) => Sql;
  description?: string;
  indexes?: ModelIndex[];
}) {
  const cols = Object.keys(spec.columns);
  const changed = cols.filter((c) => c !== spec.key).map((c) => `n.${c} IS DISTINCT FROM o.${c}`).join(" OR ");
  const k = raw(spec.key);
  const list = (alias: string) => raw(cols.map((c) => `${alias}.${c}`).join(", "));
  return model({
    type: "model",
    name: spec.name,
    schema: spec.schema,
    materialization: "incremental",
    uniqueKey: spec.key,
    incrementalStrategy: "delete+insert",
    description: spec.description,
    columns: spec.columns,
    tests: [tests.notNull(spec.key), tests.unique(spec.key)],
    indexes: spec.indexes,
    sql: ({ ref, changes, isIncremental, self }) => {
      if (!isIncremental) return spec.body({ ref });
      // A one-time filter: when the gate gives no row, `fresh` is never computed.
      const go = spec.gate ? sql` AND EXISTS (${spec.gate({ ref, changes })})` : sql``;
      return sql`WITH fresh AS (${spec.body({ ref })})
SELECT ${list("n")}, false AS _deleted FROM fresh n LEFT JOIN ${self} o ON o.${k} = n.${k}
WHERE (o.${k} IS NULL OR ${raw(changed || "false")})${go}
UNION ALL
SELECT ${list("o")}, true AS _deleted FROM ${self} o WHERE o.${k} NOT IN (SELECT ${k} FROM fresh)${go}`;
    },
  });
}

/**
 * A view's table recomputed per touched key: `rows(filter)` selects the table's rows for the
 * keys a SQL predicate admits (`filter` names the caller's key expression), `touched` the keys
 * any upstream change may affect. Rows that no longer come out are deleted. Used where a row
 * aggregates several streams (a thread's runs, tasks and usage; a pull request's reviews; an
 * issue from three trackers).
 */
export function recomputedCellTable<C extends Columns>(spec: {
  name: string;
  key: string;
  /** The partition (view key) column, when it is not the key. */
  partition?: string;
  columns: C;
  rows: (ctx: { ref: ModelSqlCtx["ref"]; filter: (keyExpr: string) => Sql }) => Sql;
  /** `self` is the table itself, for upstreams whose change touches every row. */
  touched: (ctx: { ref: ModelSqlCtx["ref"]; changes: ModelSqlCtx["changes"]; self: Sql }) => Sql;
  description?: string;
}) {
  const cols = Object.keys(spec.columns).join(", ");
  return model({
    type: "model",
    name: spec.name,
    schema: "cells",
    materialization: "cell",
    uniqueKey: spec.key,
    description: spec.description,
    columns: spec.columns,
    tests: [tests.notNull(spec.key), tests.unique(spec.key)],
    sql: ({ ref, changes, isIncremental, self }) => {
      if (!isIncremental) return spec.rows({ ref, filter: () => sql`true` });
      const rows = spec.rows({ ref, filter: (keyExpr) => sql`${raw(keyExpr)} IN (SELECT k FROM touched)` });
      return sql`WITH touched AS (${spec.touched({ ref, changes, self })}),
fresh AS (${rows})
SELECT ${raw(cols)}, false AS _deleted FROM fresh
UNION ALL
SELECT ${raw(cols)}, true AS _deleted FROM ${self}
WHERE ${raw(spec.partition ?? spec.key)} IN (SELECT k FROM touched) AND ${raw(spec.key)} NOT IN (SELECT ${raw(spec.key)} FROM fresh)`;
    },
  });
}

/** `owner/repo` -> `repo`: the board shows a repository by its name. */
export const repoName = (fullName: string) => `split_part(${fullName}, '/', 2)`;

export { t };
