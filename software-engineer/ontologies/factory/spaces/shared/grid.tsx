/** @jsxImportSource react */
// The dense grid the three grid spaces share: a toolbar (search, status facets, columns)
// over a table with header groups, a sticky header, server sorting, optional child rows under
// an expandable parent, and rows that page in as the user scrolls. The kit's `DataGrid` is
// page-based with one header row, so this is its own component in the same tokens.
import { ErrorNote, type ReadRef, type RealtimeRef } from "@trytilde/spaces";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { number } from "./format.ts";
import { type GridQuery, useGridRows } from "./live.ts";
import { type Field, parseQuery } from "./query.ts";
import { SearchInput } from "./search.tsx";
import { cx, type StatusOption } from "./ui.tsx";

export type GridColumn<R> = {
  id: string;
  header: string;
  /** The header group it sits under; columns of a group are adjacent. */
  group?: string;
  width: number;
  align?: "right";
  /** The grid read can sort by `id`. */
  sortable?: boolean;
  /** Always shown (status and the like). */
  fixed?: boolean;
  cell(row: R): ReactNode;
};

/** What the toolbar and the header set; React state, since a frame has no URL of its own. */
export type GridSearch = { q: string; status: string; sort: string; desc: boolean };

/** Child rows under their parent: the page owns which parents are open and their rows. */
export type Tree<R> = { depth(row: R): number; childCount(row: R): number; expanded(row: R): boolean; loading(row: R): boolean; toggle(row: R): void };

/** A grid's search state and its live rows: the query is parsed here, applied by the server. */
// deno-lint-ignore no-explicit-any
export function useGrid<R>(watch: RealtimeRef<any>, list: ReadRef<any>, fields: Field[], defaultSort: string, repos?: string[]) {
  const [search, setSearch] = useState<GridSearch>({ q: "", status: "", sort: defaultSort, desc: true });
  let parsed: Pick<GridQuery, "text" | "conditions"> = { text: "", conditions: [] };
  try {
    parsed = parseQuery(search.q, fields);
  } catch {
    // The search box only applies valid queries.
  }
  const data = useGridRows<R>(watch, list, { ...parsed, filter: search.status, sort: { id: search.sort, desc: search.desc }, repos });
  return { search, setSearch: (patch: Partial<GridSearch>) => setSearch((s) => ({ ...s, ...patch })), data };
}

export function GridView<R>({
  label,
  grid,
  rows,
  columns,
  fields,
  statuses,
  getRowId,
  tree,
  onRowClick,
  selectedId,
}: {
  label: string;
  grid: ReturnType<typeof useGrid<R>>;
  /** The rows to draw when they are not the grid's own (threads interleave child rows). */
  rows?: R[];
  columns: GridColumn<R>[];
  fields: Field[];
  statuses: StatusOption[];
  getRowId(row: R): string;
  tree?: Tree<R>;
  onRowClick?(row: R): void;
  selectedId?: string;
}) {
  const { search, setSearch, data } = grid;
  const [hidden, setHidden] = useState<string[]>([]);
  const shown = columns.filter((c) => !hidden.includes(c.id));
  const name = label.toLowerCase();
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-2 border-b border-tilde-line px-3 py-1.5">
        <SearchInput label={`Search ${name}`} value={search.q} fields={fields} rows={data.rows as object[]} onApply={(q) => setSearch({ q })} />
        <select aria-label="Status" className="tilde-input h-[26px] w-44 shrink-0 py-0 text-xs" value={search.status} onChange={(e) => setSearch({ status: e.target.value })}>
          <option value="">All statuses</option>
          {statuses.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label} ({number(data.facets[s.id] ?? 0)})
            </option>
          ))}
        </select>
        <span className="shrink-0 text-tilde-muted tabular-nums" aria-label="Rows">
          {data.rows.length < data.total ? `${number(data.rows.length)} of ${number(data.total)}` : number(data.total)}
        </span>
        <details className="relative shrink-0">
          <summary className="tilde-button h-[26px] cursor-pointer list-none py-0 text-xs leading-[24px]">Columns</summary>
          <div className="absolute top-[30px] right-0 z-40 max-h-96 w-52 overflow-y-auto rounded-tilde border border-tilde-line bg-tilde-surface p-2 shadow-lg">
            {columns
              .filter((c) => !c.fixed)
              .map((c) => (
                <label key={c.id} className="flex items-center gap-2 py-0.5">
                  <input
                    type="checkbox"
                    checked={!hidden.includes(c.id)}
                    onChange={(e) => setHidden((h) => (e.target.checked ? h.filter((id) => id !== c.id) : [...h, c.id]))}
                  />
                  <span className="truncate">{c.header}</span>
                  {c.group && <span className="ml-auto text-[10px] text-tilde-muted">{c.group}</span>}
                </label>
              ))}
            {hidden.length > 0 && (
              <button type="button" className="mt-1 text-tilde-accent hover:underline" onClick={() => setHidden([])}>
                Show all
              </button>
            )}
          </div>
        </details>
      </div>
      {data.error && (
        <div className="shrink-0 px-3 py-1.5">
          <ErrorNote error={data.error} />
        </div>
      )}
      <Table
        label={label}
        columns={shown}
        rows={rows ?? data.rows}
        getRowId={getRowId}
        tree={tree}
        sort={{ id: search.sort, desc: search.desc }}
        onSort={(id) => setSearch(id === search.sort ? { desc: !search.desc } : { sort: id, desc: true })}
        busy={data.busy}
        hasNext={data.hasNext}
        onLoadMore={data.more}
        onRowClick={onRowClick}
        selectedId={selectedId}
        empty={data.loading ? `Loading ${name}…` : search.q || search.status ? `No ${name} match.` : `No ${name} yet.`}
      />
    </div>
  );
}

const TREE_WIDTH = 52;

function Table<R>({
  label,
  columns,
  rows,
  getRowId,
  tree,
  sort,
  onSort,
  busy,
  hasNext,
  onLoadMore,
  onRowClick,
  selectedId,
  empty,
}: {
  label: string;
  columns: GridColumn<R>[];
  rows: R[];
  getRowId(row: R): string;
  tree?: Tree<R>;
  sort: { id: string; desc: boolean };
  onSort(id: string): void;
  busy: boolean;
  hasNext: boolean;
  onLoadMore(): void;
  onRowClick?(row: R): void;
  selectedId?: string;
  empty: string;
}) {
  // Adjacent columns of one group share a header cell; ungrouped columns get an empty one.
  const groups: { name: string; span: number }[] = [];
  for (const c of columns) {
    const last = groups[groups.length - 1];
    if (last && last.name === (c.group ?? "")) last.span++;
    else groups.push({ name: c.group ?? "", span: 1 });
  }
  const grouped = groups.some((g) => g.name);
  const width = columns.reduce((sum, c) => sum + c.width, tree ? TREE_WIDTH : 0);

  // More rows are asked for when the end of the table nears the viewport (not on a timer). The
  // observer is rebuilt as rows arrive, so a window that still does not fill the view asks again.
  const scroller = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const more = useRef(onLoadMore);
  more.current = onLoadMore;
  useEffect(() => {
    if (!hasNext || busy || !end.current) return;
    const observer = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && more.current(), {
      root: scroller.current,
      rootMargin: "240px",
    });
    observer.observe(end.current);
    return () => observer.disconnect();
  }, [hasNext, busy, rows.length]);

  const th = "border-b border-tilde-line px-2 text-left font-medium whitespace-nowrap text-tilde-muted";
  return (
    <div ref={scroller} className="min-h-0 flex-1 overflow-auto [scrollbar-width:thin]">
      <table aria-label={label} aria-busy={busy} className="min-w-full table-fixed border-separate border-spacing-0 tabular-nums" style={{ width }}>
        <colgroup>
          {tree && <col style={{ width: TREE_WIDTH }} />}
          {columns.map((c) => (
            <col key={c.id} style={{ width: c.width }} />
          ))}
        </colgroup>
        <thead className="sticky top-0 z-10 bg-tilde-canvas">
          {grouped && (
            <tr className="h-6">
              {tree && <th className={th} />}
              {groups.map((g, i) => (
                <th key={`${g.name}:${i}`} colSpan={g.span} scope="colgroup" className={cx(th, "text-[10px] tracking-wide uppercase", g.name && "border-l")}>
                  {g.name}
                </th>
              ))}
            </tr>
          )}
          <tr className="h-7">
            {tree && (
              <th className={th}>
                <span className="sr-only">Sub-agent threads</span>
              </th>
            )}
            {columns.map((c) => (
              <th
                key={c.id}
                scope="col"
                aria-sort={sort.id === c.id ? (sort.desc ? "descending" : "ascending") : undefined}
                className={cx(th, c.align === "right" && "text-right")}
              >
                {c.sortable ? (
                  <button type="button" className={cx("hover:text-tilde-ink", sort.id === c.id && "text-tilde-ink")} title={`Sort by ${c.header}`} onClick={() => onSort(c.id)}>
                    {c.header}
                    {sort.id === c.id && <span aria-hidden="true">{sort.desc ? " ↓" : " ↑"}</span>}
                  </button>
                ) : (
                  c.header
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className={busy && rows.length ? "opacity-70" : undefined}>
          {rows.map((row) => {
            const id = getRowId(row);
            const depth = tree?.depth(row) ?? 0;
            const selected = id === selectedId;
            return (
              <tr
                key={id}
                aria-selected={selected}
                tabIndex={onRowClick ? 0 : undefined}
                className={cx(
                  "h-7 outline-none hover:bg-tilde-canvas focus-visible:bg-tilde-canvas",
                  onRowClick && "cursor-pointer",
                  selected ? "bg-tilde-accent/10" : depth > 0 && "bg-tilde-canvas/60",
                )}
                onClick={() => onRowClick?.(row)}
                onKeyDown={(e) => e.key === "Enter" && e.target === e.currentTarget && onRowClick?.(row)}
              >
                {tree && (
                  <td className="border-b border-tilde-line/60 px-1" style={{ paddingLeft: 4 + Math.min(depth, 2) * 12 }}>
                    {tree.childCount(row) > 0 && (
                      <button
                        type="button"
                        aria-expanded={tree.expanded(row)}
                        aria-label={`${tree.expanded(row) ? "Hide" : "Show"} ${tree.childCount(row)} sub-agent threads`}
                        title={`${tree.childCount(row)} sub-agent threads`}
                        className="flex h-5 items-center gap-0.5 rounded px-1 text-[10px] text-tilde-muted hover:bg-tilde-line hover:text-tilde-ink"
                        onClick={(e) => {
                          e.stopPropagation();
                          tree.toggle(row);
                        }}
                      >
                        <span aria-hidden="true" className={cx("inline-block transition-transform", tree.expanded(row) && "rotate-90", tree.loading(row) && "animate-pulse")}>
                          ▸
                        </span>
                        {tree.childCount(row)}
                      </button>
                    )}
                  </td>
                )}
                {columns.map((c) => (
                  <td key={c.id} className={cx("overflow-hidden border-b border-tilde-line/60 px-2 whitespace-nowrap", c.align === "right" && "text-right")}>
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      {rows.length === 0 && (
        <p role="status" className="px-3 py-8 text-center text-tilde-muted">
          {empty}
        </p>
      )}
      <div ref={end} className="flex h-8 items-center justify-center text-tilde-muted">
        {hasNext &&
          (busy ? (
            "Loading…"
          ) : (
            <button type="button" className="hover:text-tilde-ink hover:underline" onClick={onLoadMore}>
              Load more
            </button>
          ))}
      </div>
    </div>
  );
}
