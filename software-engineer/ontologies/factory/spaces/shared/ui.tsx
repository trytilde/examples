/** @jsxImportSource react */
// Cells and badges the grids and panes share, in the preset's `tilde-*` tokens (light and dark).
import type { ReactNode } from "react";
import { ago, date } from "./format.ts";

export const cx = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(" ");

export type Tone = "active" | "attention" | "danger" | "muted" | "success";
export type StatusOption = { id: string; label: string; tone: Tone };

const dots: Record<Tone, string> = {
  active: "bg-tilde-accent",
  attention: "bg-tilde-series-4",
  danger: "bg-tilde-critical",
  muted: "bg-tilde-muted/40",
  success: "bg-tilde-good",
};

export function StatusDot({ tone, className }: { tone: Tone; className?: string }) {
  return <span aria-hidden="true" className={cx("inline-block size-1.5 shrink-0 rounded-full", dots[tone], className)} />;
}

/** A status cell: a coloured dot and its label. An id the options lack shows as it is. */
export function Status({ options, id }: { options: StatusOption[]; id: string }) {
  const option = options.find((o) => o.id === id) ?? { id, label: id, tone: "muted" as const };
  return (
    <span className={cx("inline-flex items-center gap-1.5 whitespace-nowrap", option.tone === "danger" && "text-tilde-critical", option.tone === "attention" && "font-medium")}>
      <StatusDot tone={option.tone} className={option.tone === "active" ? "animate-pulse" : undefined} />
      {option.label}
    </span>
  );
}

export const threadStatuses: StatusOption[] = [
  { id: "running", label: "Running", tone: "active" },
  { id: "needs_you", label: "Needs you", tone: "attention" },
  { id: "blocked", label: "Blocked", tone: "danger" },
  { id: "queued", label: "Queued", tone: "muted" },
  { id: "done", label: "Done", tone: "success" },
  { id: "failed", label: "Failed", tone: "danger" },
];

export const pullStatuses: StatusOption[] = [
  { id: "open", label: "Open", tone: "active" },
  { id: "merged", label: "Merged", tone: "success" },
  { id: "closed", label: "Closed", tone: "muted" },
];

export const Text = ({ value, className }: { value: string; className?: string }) => (
  <span className={cx("block truncate", className)} title={value}>
    {value}
  </span>
);
export const Mono = ({ value }: { value: string }) => <Text value={value} className="font-mono text-[11px]" />;
export const Muted = () => <span className="text-tilde-muted/60">—</span>;
export const Time = ({ value }: { value: string }) => <span title={date(value)}>{ago(value)}</span>;

const severities: Record<string, string> = {
  P0: "bg-tilde-critical/15 text-tilde-critical",
  P1: "bg-tilde-series-4/25",
  P2: "bg-tilde-line/70",
  P3: "text-tilde-muted",
};

/** A bug's row or card background, as a CSS colour: its severity colour, lightened. Translucent, so it reads on light and dark surfaces. */
export const severityTints: Record<string, string> = {
  P0: "color-mix(in oklab, var(--color-tilde-critical) 10%, transparent)",
  P1: "color-mix(in oklab, var(--color-tilde-series-4) 13%, transparent)",
  P2: "color-mix(in oklab, var(--color-tilde-line) 55%, transparent)",
  P3: "color-mix(in oklab, var(--color-tilde-line) 25%, transparent)",
};

export function Severity({ value }: { value: string }) {
  return <span className={cx("inline-block rounded px-1 font-mono text-[11px] font-semibold", severities[value])}>{value}</span>;
}

const checkTones: Record<string, Tone> = { passing: "success", failing: "danger", pending: "attention" };
export function Checks({ value }: { value: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 capitalize">
      <StatusDot tone={checkTones[value] ?? "muted"} className="size-2" />
      {value}
    </span>
  );
}

const verdictClass: Record<string, string> = { approved: "text-tilde-good", changes_requested: "text-tilde-critical", pending: "text-tilde-muted" };
/** A review state; `pending` reads "Reviewing" for the factory's reviewer and "Pending" for GitHub's. */
export function Verdict({ value, pending = "Pending" }: { value: string; pending?: string }) {
  const label = value === "approved" ? "Approved" : value === "changes_requested" ? "Changes requested" : value === "pending" ? pending : value;
  return <span className={cx("whitespace-nowrap", verdictClass[value])}>{label}</span>;
}

export function Stars({ rating }: { rating: number }) {
  const full = Math.max(0, Math.min(5, Math.round(rating)));
  return (
    <span title={`${rating} of 5`} aria-label={`${rating} of 5`}>
      <span className="text-tilde-series-4">{"★".repeat(full)}</span>
      <span className="text-tilde-muted/30">{"★".repeat(5 - full)}</span>
    </span>
  );
}

export function Progress({ done, total }: { done: number; total: number }) {
  if (!total) return <Muted />;
  return (
    <span className="flex items-center gap-1.5" title={`${done} of ${total} tasks`}>
      <span className="h-1 w-8 overflow-hidden rounded-full bg-tilde-line">
        <span className="block h-full bg-tilde-accent" style={{ width: `${(done / total) * 100}%` }} />
      </span>
      <span>
        {done}/{total}
      </span>
    </span>
  );
}

/** Whether the realtime stream behind a surface is open. */
export function LiveMark({ live }: { live: boolean }) {
  return (
    <span className={cx("inline-flex shrink-0 items-center gap-1 text-[11px]", live ? "text-tilde-good" : "text-tilde-muted")} title={live ? "Live" : "Reconnecting"}>
      <span className={cx("size-1.5 rounded-full", live ? "bg-tilde-good" : "bg-tilde-muted/50")} />
      {live ? "Live" : "Offline"}
    </span>
  );
}

/** A space that fills its frame: a title bar, then whatever scrolls inside. */
export function Shell({ title, live, children }: { title: string; live: boolean; children: ReactNode }) {
  return (
    <main className="flex h-screen flex-col overflow-hidden bg-tilde-surface text-xs text-tilde-ink">
      <header className="flex h-9 shrink-0 items-center gap-3 border-b border-tilde-line px-3">
        <h1 className="text-sm font-semibold tracking-tight">{title}</h1>
        <LiveMark live={live} />
      </header>
      {children}
    </main>
  );
}
