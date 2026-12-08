/** @jsxImportSource react */
// The board as one flat table: every issue the filters let through. Fixed layout: each column
// keeps its width whatever the rows hold, overflow ends in an ellipsis (the cell's title has the
// whole text), and only dragging a header's edge changes a width (double-click resets it). Only
// sortable columns sort; the sort is the board's, shared with the card view. Order, visibility
// and widths come from the column panel (./columns.tsx).
import { motion } from "motion/react";
import { type ReactNode, useRef, useState } from "react";
import { type FactoryIssue, groupOf, origin, RunDot, runLabels, SourceMark, stateLabel, stages, TypePill, types } from "../shared/factory.tsx";
import { cx, Muted, Severity, severityTints, Time } from "../shared/ui.tsx";
import { ColumnPanel, useColumns } from "./columns.tsx";
import { BrandIcon } from "../shared/brands.tsx";
import { AgentAvatar } from "../shared/agent-avatar.tsx";

export type Sort = { id: string; desc: boolean } | undefined;

export type TableColumn = {
  id: string;
  header: string;
  width: number;
  align?: "right";
  /** The cell's tooltip: its whole text. */
  text(i: FactoryIssue): string;
  cell(i: FactoryIssue): ReactNode;
  /** Sortable columns only. */
  sort?(i: FactoryIssue): string | number;
};

const MIN_WIDTH = 48;
const stateOrder = (i: FactoryIssue) => (i.state === "cancelled" ? stages.length : stages.findIndex((s) => s.id === i.state));
const typeLabel = (i: FactoryIssue) => types.find((t) => t.id === i.type)!.label;

export const columns: TableColumn[] = [
  { id: "state", header: "State", width: 104, sort: stateOrder, text: (i) => stateLabel(i.state), cell: (i) => stateLabel(i.state) },
  { id: "severity", header: "Sev", width: 64, sort: (i) => i.severity ?? "P9", text: (i) => i.severity ?? "", cell: (i) => (i.severity ? <Severity value={i.severity} /> : <Muted />) },
  { id: "type", header: "Type", width: 150, text: typeLabel, cell: (i) => <TypePill type={i.type} origin={i.typeOrigin} /> },
  {
    id: "source",
    header: "Signal",
    width: 170,
    sort: (i) => i.key,
    text: (i) => i.key,
    cell: (i) => (
      <span className="flex min-w-0 items-center gap-1.5">
        <SourceMark issue={i} />
        <span className="truncate font-mono text-[11px] text-tilde-muted">{i.key}</span>
      </span>
    ),
  },
  {
    id: "issue",
    header: "Issue",
    width: 150,
    text: (i) => i.issue?.key ?? "",
    cell: (i) =>
      i.issue ? (
        <a href={i.issue.url} target="_blank" rel="noreferrer" className="flex min-w-0 items-center gap-1.5 hover:underline" title={`Open ${i.issue.key} in ${i.issue.system === "linear" ? "Linear" : "GitHub"}`} onClick={(e) => e.stopPropagation()}>
          <BrandIcon name={i.issue.system} />
          <span className="truncate font-mono text-[11px]">{i.issue.key}</span>
          <span aria-hidden="true" className="text-tilde-muted">
            ↗
          </span>
        </a>
      ) : (
        <Muted />
      ),
  },
  { id: "title", header: "Title", width: 380, text: (i) => i.title, cell: (i) => <span className="font-medium">{i.title}</span> },
  { id: "from", header: "From", width: 210, text: origin, cell: (i) => <span className="text-tilde-muted">{origin(i)}</span> },
  { id: "project", header: "Project", width: 128, text: groupOf, cell: groupOf },
  { id: "repo", header: "Repository", width: 120, text: (i) => i.repo, cell: (i) => i.repo || <Muted /> },
  {
    id: "agent",
    header: "Agent",
    width: 150,
    text: (i) => (i.agent ? `${i.agent}: ${runLabels[i.run]}` : runLabels[i.run]),
    cell: (i) => (
      <span className="flex min-w-0 items-center gap-1.5">
        <RunDot run={i.run} />
        {i.agent && <AgentAvatar id={i.agent} size={18} />}
        <span className="truncate">{i.agent ?? <Muted />}</span>
      </span>
    ),
  },
  { id: "labels", header: "Labels", width: 160, text: (i) => i.labels.join(", "), cell: (i) => (i.labels.length ? <span className="font-mono text-[11px]">{i.labels.join(", ")}</span> : <Muted />) },
  { id: "created", header: "Date added", width: 96, align: "right", sort: (i) => i.createdAt, text: (i) => new Date(i.createdAt).toLocaleString(), cell: (i) => <Time value={i.createdAt} /> },
  // The issue's last activity: its own, its agent's or its pull request's.
  { id: "updated", header: "Last activity", width: 96, align: "right", sort: (i) => i.updatedAt, text: (i) => new Date(i.updatedAt).toLocaleString(), cell: (i) => <Time value={i.updatedAt} /> },
];

/** Shown until someone changes them in the column panel. */
export const defaultHidden = ["repo", "labels", "created"];

/** Orders issues by a sortable column; ties go to the most recent. */
export function sortIssues(issues: FactoryIssue[], sort: NonNullable<Sort>) {
  const by = columns.find((c) => c.id === sort.id)?.sort;
  if (!by) return issues;
  return [...issues].sort((a, b) => {
    const x = by(a);
    const y = by(b);
    const order = x < y ? -1 : x > y ? 1 : 0;
    return (sort.desc ? -order : order) || b.updatedAt.localeCompare(a.updatedAt);
  });
}

/** Ascending, descending, then off. */
export const nextSort = (sort: Sort, id: string): Sort => (sort?.id !== id ? { id, desc: false } : sort.desc ? undefined : { id, desc: true });

const tintOf = (issue: FactoryIssue) => (issue.type === "bug" && issue.severity ? severityTints[issue.severity] : undefined);
const reflow = { duration: 0.2, ease: "easeOut" } as const;

export function IssueTable({ issues, sort, onSort, selected, onOpen, panelOpen }: { issues: FactoryIssue[]; sort: Sort; onSort(sort: Sort): void; selected?: string; onOpen(issue: FactoryIssue): void; panelOpen?: boolean }) {
  const layout = useColumns(columns.map((c) => c.id), defaultHidden);
  const [resizing, setResizing] = useState(false);
  const visible = layout.order.filter((id) => !layout.hidden.includes(id)).map((id) => columns.find((c) => c.id === id)!);
  const width = (c: TableColumn) => layout.widths[c.id] ?? c.width;
  // Column moves animate; a resize follows the pointer.
  const move = resizing ? false : ("position" as const);

  // Dragging a header reorders: it starts past a 5px move, so a click still sorts, and the click
  // that ends a drag is swallowed. The order is the column panel's, so both stay in step.
  const heads = useRef<Record<string, HTMLTableCellElement | null>>({});
  const scroller = useRef<HTMLDivElement>(null);
  const swallowClick = useRef(false);
  const [moving, setMoving] = useState<{ id: string; to: number }>();
  const startMove = (c: TableColumn, e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const startX = e.clientX;
    const ids = visible.map((v) => v.id);
    let to = -1;
    const slot = (x: number) => {
      const i = ids.findIndex((id) => {
        const r = heads.current[id]!.getBoundingClientRect();
        return x < r.left + r.width / 2;
      });
      return i < 0 ? ids.length : i;
    };
    const onMove = (ev: PointerEvent) => {
      if (to < 0 && Math.abs(ev.clientX - startX) < 5) return;
      to = slot(ev.clientX);
      setMoving({ id: c.id, to });
    };
    const onUp = () => {
      globalThis.removeEventListener("pointermove", onMove);
      globalThis.removeEventListener("pointerup", onUp);
      setMoving(undefined);
      if (to < 0) return;
      swallowClick.current = true;
      setTimeout(() => (swallowClick.current = false), 0);
      const from = ids.indexOf(c.id);
      if (to === from || to === from + 1) return;
      const placed = ids.filter((id) => id !== c.id);
      placed.splice(to > from ? to - 1 : to, 0, c.id);
      // Hidden columns keep their places: the moved one goes before its new right-hand neighbour.
      const next = placed[placed.indexOf(c.id) + 1];
      const order = layout.order.filter((id) => id !== c.id);
      order.splice(next ? order.indexOf(next) : order.length, 0, c.id);
      layout.setOrder(order);
    };
    globalThis.addEventListener("pointermove", onMove);
    globalThis.addEventListener("pointerup", onUp);
  };
  const indicator = (() => {
    if (!moving || !scroller.current) return undefined;
    const base = scroller.current.getBoundingClientRect().left - scroller.current.scrollLeft;
    const at = visible[moving.to];
    const r = heads.current[at ? at.id : visible[visible.length - 1].id]!.getBoundingClientRect();
    return (at ? r.left : r.right) - base;
  })();

  const drag = (c: TableColumn, startX: number) => {
    const start = width(c);
    setResizing(true);
    const onMove = (e: PointerEvent) => layout.setWidth(c.id, Math.max(MIN_WIDTH, Math.round(start + e.clientX - startX)));
    const onUp = () => {
      setResizing(false);
      globalThis.removeEventListener("pointermove", onMove);
      globalThis.removeEventListener("pointerup", onUp);
    };
    globalThis.addEventListener("pointermove", onMove);
    globalThis.addEventListener("pointerup", onUp);
  };

  return (
    <div className="relative flex min-h-0 min-w-0 flex-1">
      <div ref={scroller} className={cx("relative min-h-0 min-w-0 flex-1 overflow-auto pr-7 [scrollbar-width:thin]", resizing && "cursor-col-resize select-none", moving && "cursor-grabbing select-none")}>
        {indicator !== undefined && <span aria-hidden="true" className="pointer-events-none absolute top-0 z-20 h-full w-0.5 -translate-x-1/2 rounded-full bg-tilde-accent" style={{ left: indicator }} />}
        <table aria-label="Issues" className="table-fixed border-separate border-spacing-0" style={{ width: visible.reduce((sum, c) => sum + width(c), 0) }}>
          <colgroup>
            {visible.map((c) => (
              <col key={c.id} style={{ width: width(c) }} />
            ))}
          </colgroup>
          <thead>
            <tr>
              {visible.map((c) => {
                const active = sort?.id === c.id;
                return (
                  <motion.th
                    layout={move}
                    transition={reflow}
                    key={c.id}
                    scope="col"
                    ref={(el: HTMLTableCellElement | null) => {
                      heads.current[c.id] = el;
                    }}
                    title="Drag to reorder"
                    onPointerDown={(e: React.PointerEvent) => startMove(c, e)}
                    aria-sort={active ? (sort.desc ? "descending" : "ascending") : undefined}
                    className={cx(
                      "group sticky top-0 z-10 h-8 overflow-hidden border-b border-tilde-line bg-tilde-surface px-2 text-left font-medium whitespace-nowrap text-tilde-muted select-none",
                      moving ? "cursor-grabbing" : "cursor-grab",
                      moving?.id === c.id && "opacity-50",
                      c.align === "right" && "text-right",
                    )}
                  >
                    {c.sort ? (
                      <button
                        type="button"
                        title={active ? (sort.desc ? "Sorted descending; click to clear" : "Sorted ascending; click for descending") : `Sort by ${c.header.toLowerCase()}`}
                        className={cx("inline-flex max-w-full items-center gap-1 hover:text-tilde-ink", !moving && "cursor-pointer", active && "text-tilde-ink", c.align === "right" && "flex-row-reverse")}
                        onClick={() => !swallowClick.current && onSort(nextSort(sort, c.id))}
                      >
                        <span className="truncate">{c.header}</span>
                        <SortIcon state={active ? (sort.desc ? "desc" : "asc") : "none"} />
                      </button>
                    ) : (
                      <span className="block truncate">{c.header}</span>
                    )}
                    <span
                      role="separator"
                      aria-orientation="vertical"
                      aria-label={`Resize ${c.header}`}
                      title="Drag to resize; double-click to reset"
                      className="absolute inset-y-0 right-0 w-1.5 cursor-col-resize touch-none after:absolute after:inset-y-1.5 after:right-0.5 after:w-px after:bg-tilde-line group-hover:after:bg-tilde-muted/60 hover:after:bg-tilde-accent!"
                      onPointerDown={(e) => {
                        // Resizing, not reordering.
                        e.stopPropagation();
                        e.preventDefault();
                        drag(c, e.clientX);
                      }}
                      onDoubleClick={() => layout.setWidth(c.id, undefined)}
                    />
                  </motion.th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {issues.map((issue) => (
              <tr
                key={issue.id}
                aria-selected={selected === issue.id}
                className={cx("cursor-pointer", !tintOf(issue) && "hover:bg-tilde-canvas", selected === issue.id && "outline-2 -outline-offset-2 outline-tilde-accent")}
                style={tintOf(issue) ? { background: tintOf(issue) } : undefined}
                onClick={() => onOpen(issue)}
              >
                {visible.map((c) => (
                  <motion.td
                    layout={move}
                    transition={reflow}
                    key={c.id}
                    title={c.text(issue) || undefined}
                    className={cx("h-9 overflow-hidden border-b border-tilde-line/60 px-2 text-ellipsis whitespace-nowrap", c.align === "right" && "text-right text-tilde-muted")}
                  >
                    {c.cell(issue)}
                  </motion.td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!issues.length && <p className="sticky left-0 px-3 py-10 text-center text-tilde-muted">No issues match.</p>}
      </div>
      <ColumnPanel columns={columns} layout={layout} initialOpen={panelOpen} />
    </div>
  );
}

function SortIcon({ state }: { state: "asc" | "desc" | "none" }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 12 12" className={cx("size-2.5 shrink-0", state === "none" && "opacity-40")}>
      <path d="M6 1.5 9 5H3z" fill="currentColor" opacity={state === "desc" ? 0.3 : 1} />
      <path d="M6 10.5 3 7h6z" fill="currentColor" opacity={state === "asc" ? 0.3 : 1} />
    </svg>
  );
}

