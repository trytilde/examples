/** @jsxImportSource react */
// Board: the factory's work as cards, from every source (Linear, GitHub, Sentry, CloudWatch, and
// people asking Ash or making an issue here), each in its state: Intake to Done, with Cancelled
// apart. The stage run, pull request and agent working an issue ride on its card. Cards in a
// column per state, or a table grouped by state; the view and the state picked are in the URL.
//
// `Board` is the space: it reads `watchBoard` and invokes the ontology's actions. `BoardView` is
// the board itself over cards it is given, which is also how the stories draw it.
import { classifyIssue, createIssue, startIncidentTriage, startStage, watchBoard, watchIssue } from "@tilde/contract";
import { ErrorNote, useAction } from "@trytilde/spaces";
import { type ReactNode, useState } from "react";
import { fromRow, withDetail } from "../shared/board.ts";
import { number } from "../shared/format.ts";
import { type FactoryIssue, groupOf, SeverityIcon, sourceFilters, sourceKey, TypeIcon, type IssueState, RunDot, SourceMark, type Stage, stages, stateLabel, types } from "../shared/factory.tsx";
import { useLive } from "../shared/live.ts";
import { BrandIcon } from "../shared/brands.tsx";
import { type MultiOption, Segmented, ToolbarMulti, ToolbarSearch, ToolbarSelect, ToolbarToggle } from "../shared/toolbar.tsx";
import { cx } from "../shared/ui.tsx";
import { AnimatePresence } from "motion/react";
import { AgentAvatar } from "../shared/agent-avatar.tsx";
import { Avatar, boardPalette, Column, IssueCard } from "./cards.tsx";
import { type AshChat, Composer, type Draft } from "./composer.tsx";
import { IssueDetail } from "./detail.tsx";
import { columns as tableColumns, IssueTable, type Sort, sortIssues } from "./table.tsx";

export const title = "Board";

export default function Board() {
  const board = useLive(watchBoard, { input: {} });
  const create = useAction(createIssue);
  const [failure, setFailure] = useState<string>();
  const issues = (board.last?.rows ?? []).map(fromRow);
  const onCreate = async (d: Draft) => {
    setFailure(undefined);
    const made = await create.run({
      key: "factory",
      input: { title: d.title, description: d.description || undefined, type: d.type, severity: d.severity, attachments: (d.attachments ?? []).map((a) => a.url), channel: "board", conversation: [] },
    });
    if (made.status === "failed") setFailure(made.error ?? "The issue was not created");
  };
  return (
    <BoardView
      issues={issues}
      loading={!board.last}
      error={board.error ?? (failure ? { message: failure } : undefined)}
      onCreate={(d) => void onCreate(d)}
      renderDetail={(issue, onClose) => <LiveDetail key={issue.id} issue={issue} onClose={onClose} />}
    />
  );
}

/** A card's panel, live: the card with everything `watchIssue` knows about it, and the actions a person takes there. */
function LiveDetail({ issue, onClose }: { issue: FactoryIssue; onClose(): void }) {
  const detail = useLive(watchIssue, { input: { id: issue.id } }).last;
  const classify = useAction(classifyIssue);
  const start = useAction(startStage);
  const triage = useAction(startIncidentTriage);
  return (
    <IssueDetail
      issue={detail ? withDetail(issue, detail) : issue}
      onClose={onClose}
      onClassify={issue.kind === "incident" ? undefined : (type) => void classify.run({ key: issue.id, input: { type } })}
      onStart={() => void (issue.kind === "incident" ? triage.run({ key: issue.id, input: {} }) : start.run({ key: issue.id, input: {} }))}
    />
  );
}

export type View = "cards" | "table";
type Filter = Stage | "all" | "cancelled";

/** A URL search parameter as state, so a reload or a shared link keeps it. */
function useUrlParam<T extends string>(name: string, initial: T | undefined, fallback: T, valid?: readonly string[]) {
  const [value, setValue] = useState<T>(() => {
    if (initial) return initial;
    const fromUrl = new URLSearchParams(globalThis.location?.search).get(name);
    return fromUrl && (!valid || valid.includes(fromUrl)) ? (fromUrl as T) : fallback;
  });
  const set = (next: T) => {
    setValue(next);
    try {
      const url = new URL(globalThis.location.href);
      if (next) url.searchParams.set(name, next);
      else url.searchParams.delete(name);
      history.replaceState(history.state, "", url);
    } catch {
      // A sandboxed frame may refuse; the state still holds.
    }
  };
  return [value, set] as const;
}

const filters = ["all", "cancelled", ...stages.map((s) => s.id)] as const;
/** The sort as a URL value: `updated.desc`, or `none` for the board's own order. */
const sortValues = ["none", ...tableColumns.filter((c) => c.sort).flatMap((c) => [`${c.id}.asc`, `${c.id}.desc`])];

/** Needing a person first, then stuck, then by severity, then the most recent. */
function rank(i: FactoryIssue) {
  const run = i.run === "needs_you" ? 0 : i.run === "blocked" || i.run === "failed" ? 1 : 2;
  return run * 10 + (i.severity ? Number(i.severity.slice(1)) : 5);
}
const byRank = (a: FactoryIssue, b: FactoryIssue) => rank(a) - rank(b) || (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0);

export function BoardView({
  issues: given,
  loading = false,
  error,
  initialView,
  initialFilter,
  initialSelected,
  initialComposer,
  initialAshThread,
  initialPanelOpen,
  initialSort,
  onCreate,
  renderDetail = (issue, onClose) => <IssueDetail key={issue.id} issue={issue} onClose={onClose} />,
  ash,
}: {
  issues: FactoryIssue[];
  /** A new issue from the composer. */
  onCreate(draft: Draft): void;
  /** A card's panel; by default the card as it is. */
  renderDetail?(issue: FactoryIssue, onClose: () => void): ReactNode;
  /** Chatting with Ash from the board, where the host can start a conversation with it. */
  ash?: AshChat;
  loading?: boolean;
  error?: { rawMessage?: string; message: string };
  initialView?: View;
  initialFilter?: Filter;
  initialSelected?: string;
  /** Opens the composer: a new issue, or a chat with Ash. */
  initialComposer?: "issue" | "ash";
  /** Opens Ask Ash already grown into the chat on this thread. */
  initialAshThread?: string;
  /** Opens the table's column panel. */
  initialPanelOpen?: boolean;
  /** `updated.desc`, `severity.asc`… */
  initialSort?: string;
}) {
  const [view, setView] = useUrlParam<View>("view", initialView, "cards", ["cards", "table"]);
  // Shared by both views, like the filters.
  const [sortValue, setSortValue] = useUrlParam<string>("sort", initialSort, "none", sortValues);
  const sort: Sort = sortValue === "none" ? undefined : { id: sortValue.split(".")[0], desc: sortValue.endsWith(".desc") };
  const setSort = (next: Sort) => setSortValue(next ? `${next.id}.${next.desc ? "desc" : "asc"}` : "none");
  const [filter, setFilter] = useUrlParam<Filter>("state", initialFilter, "all", filters);
  // One filter state for both views, so toggling the view keeps it.
  const [query, setQuery] = useState("");
  const [source, setSource] = useState<string[]>([]);
  const [type, setType] = useState<string[]>([]);
  const [severity, setSeverity] = useState<string[]>([]);
  // People and agents: an issue matches when its reporter or its agent is picked.
  const [users, setUsers] = useState<string[]>([]);
  const [group, setGroup] = useState("");
  const [onlyYou, setOnlyYou] = useState(false);
  // The open issue is in the URL too, so a link opens it.
  const [selectedValue, setSelectedValue] = useUrlParam<string>("issue", initialSelected, "");
  const selected = selectedValue || undefined;
  const setSelected = (id: string | undefined) => setSelectedValue(id ?? "");
  const [composer, setComposer] = useState(initialComposer);
  const issues = given;

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matching = issues.filter((i) => {
    if (source.length && !source.includes(sourceKey(i))) return false;
    if (type.length && !type.includes(i.type)) return false;
    if (severity.length && !severity.includes(i.severity ?? "none")) return false;
    if (users.length && !users.includes(`person:${i.reporter}`) && !users.includes(`agent:${i.agent}`)) return false;
    if (group && groupOf(i) !== group) return false;
    if (onlyYou && i.run !== "needs_you") return false;
    const text = [i.key, i.title, i.repo, i.project, i.agent, i.reporter, ...i.labels].join(" ").toLowerCase();
    return words.every((w) => text.includes(w));
  });
  const count = (state: IssueState, list = matching) => list.filter((i) => i.state === state).length;
  // The picked sort, else needing a person, stuck, severity, recency.
  const sorted = (list: FactoryIssue[]) => (sort ? sortIssues(list, sort) : [...list].sort(byRank));
  const shown = sorted(matching.filter((i) => (filter === "all" ? i.state !== "cancelled" : i.state === filter)));
  const youCount = issues.filter((i) => i.run === "needs_you").length;
  const open = issues.find((i) => i.id === selected);
  const narrowed = !!(query || source.length || type.length || severity.length || users.length || group || onlyYou);
  const agents = [...new Set(issues.map((i) => i.agent).filter((a): a is string => !!a))].sort();
  const people = [...new Set(issues.map((i) => i.reporter).filter((r): r is string => !!r))].sort();
  const userOptions: MultiOption[] = [
    ...people.map((p) => ({ value: `person:${p}`, label: p, group: "People", icon: <Avatar name={p} className="ms-0 size-[18px] text-[8px] shadow-none" /> })),
    ...agents.map((a) => ({ value: `agent:${a}`, label: a, group: "Agents", icon: <AgentAvatar id={a} size={18} /> })),
  ];
  const groups = [...new Set(issues.map(groupOf))].sort();

  return (
    <main className="flex h-screen flex-col overflow-hidden bg-tilde-surface text-xs text-tilde-ink">
      <h1 className="sr-only">{title}</h1>
      <nav aria-label="States" className="flex h-9 shrink-0 items-center gap-0.5 overflow-x-auto border-b border-tilde-line px-2 whitespace-nowrap [scrollbar-width:none]">
        <StateTab label="All" count={matching.filter((i) => i.state !== "cancelled").length} current={filter === "all"} loading={loading} onClick={() => setFilter("all")} />
        <span aria-hidden="true" className="mx-1 h-4 border-l border-tilde-line" />
        {stages.map((s, i) => (
          <span key={s.id} className="contents">
            {i > 0 && (
              <span aria-hidden="true" className="text-tilde-muted/40">
                →
              </span>
            )}
            <StateTab label={s.label} hint={s.hint} count={count(s.id)} current={filter === s.id} loading={loading} onClick={() => setFilter(s.id)} />
          </span>
        ))}
        <span className="flex-1" />
        <StateTab label="Cancelled" hint="Closed without a fix: duplicates, won't do, noise" count={count("cancelled")} current={filter === "cancelled"} loading={loading} onClick={() => setFilter("cancelled")} />
      </nav>
      <div role="search" aria-label="Filters" className="flex min-h-10 shrink-0 flex-wrap items-center gap-2 border-b border-tilde-line px-3 py-1.5 text-[11px]">
        <ToolbarSearch label="Search the board" placeholder="Search title, key, person, label…" value={query} onChange={setQuery} />
        <ToolbarMulti label="Signal" prefix="Signal" values={source} onChange={setSource} options={sourceFilters.map((f) => ({ value: f.value, label: f.label, icon: <BrandIcon name={f.brand} className="size-3" /> }))} />
        <ToolbarMulti label="Type" prefix="Type" values={type} onChange={setType} options={types.map((t) => ({ value: t.id, label: t.label, icon: <TypeIcon type={t.id} className="size-3" /> }))} />
        <ToolbarMulti
          label="Severity"
          prefix="Severity"
          values={severity}
          onChange={setSeverity}
          options={[...["P0", "P1", "P2", "P3"].map((p) => ({ value: p, label: `${p} · ${["Urgent", "High", "Medium", "Low"][Number(p[1])]}`, icon: <SeverityIcon severity={p} /> })), { value: "none", label: "None", icon: <SeverityIcon severity="none" /> }]}
        />
        <ToolbarMulti label="User" prefix="User" values={users} onChange={setUsers} options={userOptions} />
        <ToolbarSelect label="Project" prefix="Project" value={group} onChange={setGroup} options={[{ value: "", label: "All" }, ...groups.map((g) => ({ value: g, label: g }))]} />
        <ToolbarToggle pressed={onlyYou} onClick={() => setOnlyYou((v) => !v)}>
          <RunDot run="needs_you" />
          Needs you <span className="tabular-nums">{number(youCount)}</span>
        </ToolbarToggle>
        {narrowed && (
          <button
            type="button"
            className="h-[26px] px-1 text-tilde-accent hover:underline"
            onClick={() => {
              setQuery("");
              setGroup("");
              for (const reset of [setSource, setType, setSeverity, setUsers]) reset([]);
              setOnlyYou(false);
            }}
          >
            Reset
          </button>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          <HeaderButton onClick={() => setComposer("issue")}>
            <span aria-hidden="true" className="text-[13px] leading-none">
              +
            </span>
            Issue
          </HeaderButton>
          {ash && (
            <HeaderButton onClick={() => setComposer("ash")}>
              <SourceMark issue={{ source: "chat" }} />
              Ask Ash
            </HeaderButton>
          )}
          <Segmented label="View" value={view} onChange={setView} options={[{ value: "cards", label: "Cards" }, { value: "table", label: "Table" }]} />
        </div>
      </div>
      {error && (
        <div className="shrink-0 px-3 py-1.5">
          <ErrorNote error={error} />
        </div>
      )}
      <div className="relative flex min-h-0 flex-1 overflow-hidden bg-[var(--board-page)]" style={boardPalette}>
        {!loading && !error && !issues.length ? (
          <EmptyBoard onAsk={ash && (() => setComposer("ash"))} onNew={() => setComposer("issue")} />
        ) : view === "table" ? (
          <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-tilde-surface">
            {loading ? <Skeleton /> : <IssueTable issues={shown} sort={sort} onSort={setSort} selected={selected} onOpen={(i) => setSelected(i.id)} panelOpen={initialPanelOpen} />}
          </div>
        ) : filter === "all" ? (
          <div className="flex min-h-0 flex-1 gap-2 overflow-x-auto px-3 py-3 sm:px-6 [scrollbar-width:thin]">
            {stages.map((s) => {
              const cards = shown.filter((i) => i.state === s.id);
              return (
                <Column key={s.id} label={s.label} hint={s.hint} visible={cards.length} total={count(s.id, issues)} loading={loading}>
                  {loading ? <Skeleton /> : cards.length ? cards.map((i) => <IssueCard key={i.id} issue={i} selected={selected === i.id} onOpen={() => setSelected(i.id)} />) : <p className="px-3 py-6 text-center text-tilde-muted">{narrowed ? "No issues match." : "Nothing here."}</p>}
                </Column>
              );
            })}
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 sm:px-6 [scrollbar-width:thin]">
            {loading ? (
              <Skeleton />
            ) : shown.length ? (
              <ul aria-label={stateLabel(filter as IssueState)} className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-2">
                {shown.map((i) => (
                  <li key={i.id}>
                    <IssueCard issue={i} selected={selected === i.id} onOpen={() => setSelected(i.id)} />
                  </li>
                ))}
              </ul>
            ) : (
              <Nothing narrowed={narrowed} />
            )}
          </div>
        )}
        {open && renderDetail(open, () => setSelected(undefined))}
        <AnimatePresence>{composer && <Composer key={composer} mode={composer} ash={ash} ashThread={composer === "ash" ? initialAshThread : undefined} onClose={() => setComposer(undefined)} onCreate={onCreate} />}</AnimatePresence>
      </div>
    </main>
  );
}

function StateTab({ label, hint, count, current, loading, onClick }: { label: string; hint?: string; count: number; current: boolean; loading: boolean; onClick(): void }) {
  return (
    <button
      type="button"
      title={hint}
      aria-current={current ? "page" : undefined}
      className={cx("inline-flex h-7 shrink-0 items-center gap-1.5 rounded-tilde px-2", current ? "bg-tilde-canvas font-semibold text-tilde-ink shadow-sm" : "text-tilde-muted hover:text-tilde-ink")}
      onClick={onClick}
    >
      {label}
      <span className={cx("rounded-full px-1.5 text-[11px] tabular-nums", current ? "bg-tilde-line" : "bg-tilde-line/60")}>{loading ? "…" : number(count)}</span>
    </button>
  );
}

const Skeleton = () => (
  <div className="space-y-1.5 p-1.5" aria-hidden="true">
    {[0, 1, 2].map((i) => (
      <div key={i} className="h-16 animate-pulse rounded-tilde bg-tilde-line/40" />
    ))}
  </div>
);

const Nothing = ({ narrowed }: { narrowed: boolean }) => <p className="px-3 py-10 text-center text-tilde-muted">{narrowed ? "No issues match." : "Nothing here."}</p>;

function EmptyBoard({ onAsk, onNew }: { onAsk?(): void; onNew(): void }) {
  return (
    <div className="m-auto max-w-sm space-y-2 p-6 text-center">
      <h2 className="text-sm font-semibold">No issues yet</h2>
      <p className="text-tilde-muted">
        Issues arrive from GitHub and Linear, and incidents from Sentry and CloudWatch, once they are connected, or when someone asks Ash or makes one here. Each starts in Intake.
      </p>
      <div className="flex justify-center gap-1.5 pt-1">
        <HeaderButton onClick={onNew}>+ Issue</HeaderButton>
        {onAsk && (
          <HeaderButton onClick={onAsk}>
            <SourceMark issue={{ source: "chat" }} />
            Ask Ash
          </HeaderButton>
        )}
      </div>
    </div>
  );
}

const HeaderButton = ({ onClick, children }: { onClick(): void; children: ReactNode }) => (
  <button type="button" className="inline-flex h-[26px] items-center gap-1.5 rounded-md border border-tilde-line bg-tilde-surface px-2 text-[11px] hover:bg-tilde-canvas" onClick={onClick}>
    {children}
  </button>
);
