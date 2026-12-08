/** @jsxImportSource react */
// The board's card view: a column per state, each card with the key and group, avatars, the
// severity as a priority chip, type and source tags, the title and a date line. The look follows
// BoardUI's project board template (its computed light and dark values, below); the run dot and a
// bug's severity tint are the factory's own. New issues come from the composer (./composer.tsx).
import { type CSSProperties, type ReactNode, useState } from "react";
import { type FactoryIssue, groupOf, type IssueType, RunDot, SourceMark, sources, type Stage, TypePill, types } from "../shared/factory.tsx";
import { AgentAvatar } from "../shared/agent-avatar.tsx";
import { BrandIcon } from "../shared/brands.tsx";
import { cx, severityTints } from "../shared/ui.tsx";

/** The template's surfaces; `light-dark()` follows the frame's colour scheme. */
export const boardPalette = {
  "--board-page": "light-dark(#ffffff, #121212)",
  "--board-column": "light-dark(#f7f7f7, #171717)",
  "--board-card": "light-dark(#ffffff, rgb(38 38 38 / 0.6))",
  "--board-ring": "light-dark(#ebebeb, #404040)",
  "--board-tag": "light-dark(#ffffff, #262626)",
  "--board-avatar": "light-dark(#d4d4d4, #262626)",
  "--board-avatar-ring": "light-dark(#ffffff, #1f1f1f)",
} as CSSProperties;

const priorities: Record<string, { label: string; className: string }> = {
  P0: { label: "Urgent", className: "bg-[light-dark(#ffccd3,rgb(77_2_24/0.6))] text-[light-dark(#a50036,#ff2056)]" },
  P1: { label: "High", className: "bg-[light-dark(#ffd6a7,rgb(68_19_6/0.6))] text-[light-dark(#9f2d00,#ff6900)]" },
  P2: { label: "Medium", className: "bg-[light-dark(#fff085,rgb(67_32_4/0.6))] text-[light-dark(#894b00,#f0b100)]" },
  P3: { label: "Low", className: "bg-[light-dark(#bedbff,rgb(22_36_86/0.6))] text-[light-dark(#193cb8,#8ec5ff)]" },
};

export function Priority({ severity }: { severity: string }) {
  const p = priorities[severity];
  if (!p) return null;
  return (
    <span title={`Severity ${severity}`} className={cx("inline-flex h-[22px] items-center rounded-md px-1.5 text-[13px] leading-[18px] font-medium whitespace-nowrap", p.className)}>
      {severity} · {p.label}
    </span>
  );
}

const Tag = ({ children, title }: { children: ReactNode; title?: string }) => (
  <span
    title={title}
    className="inline-flex h-[22px] items-center gap-1 rounded-md bg-[var(--board-tag)] px-1.5 text-[13px] leading-[18px] font-medium whitespace-nowrap text-tilde-muted shadow-[inset_0_0_0_1px_var(--board-ring)]"
  >
    {children}
  </span>
);

const avatarColours = ["--color-tilde-series-1", "--color-tilde-series-2", "--color-tilde-series-3", "--color-tilde-series-5", "--color-tilde-accent"];

/** Initials in a 22px circle, ringed in the card's colour so a pair overlaps cleanly. An agent gets a colour from its name. */
export function Avatar({ name, agent, className }: { name: string; agent?: boolean; className?: string }) {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const initials = name
    .replace(/^@|\(.*\)/g, "")
    .split(/[\s_-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  return (
    <span
      role="img"
      aria-label={agent ? `Agent ${name}` : name}
      title={agent ? `Agent: ${name}` : name}
      className={cx(
        "-ms-1 inline-flex size-[22px] shrink-0 items-center justify-center rounded-full text-[9px] font-semibold shadow-[0_0_0_2px_var(--board-avatar-ring)] first:ms-0",
        agent ? "text-white" : "bg-[var(--board-avatar)] text-tilde-muted",
        className,
      )}
      style={agent ? { background: `var(${avatarColours[hash % avatarColours.length]})` } : undefined}
    >
      {initials || "?"}
    </span>
  );
}

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
function dateLine(issue: FactoryIssue) {
  if (issue.state === "done") return `Completed ${day.format(new Date(issue.updatedAt))}`;
  if (issue.state === "cancelled") return `Cancelled ${day.format(new Date(issue.updatedAt))}`;
  return `Since ${day.format(new Date(issue.createdAt))}`;
}

export function IssueCard({ issue, selected, onOpen }: { issue: FactoryIssue; selected: boolean; onOpen(): void }) {
  const tint = issue.type === "bug" && issue.severity ? severityTints[issue.severity] : undefined;
  return (
    <button
      type="button"
      aria-current={selected || undefined}
      aria-label={`${issue.key} ${issue.title}`}
      className={cx(
        "flex w-full flex-col items-stretch gap-2 rounded-xl p-3 text-left shadow-[0_1px_1px_rgb(0_0_0/0.05)] outline-none focus-visible:ring-[2.5px] focus-visible:ring-tilde-accent/50",
        selected && "ring-2 ring-tilde-accent",
      )}
      style={{ background: tint ? `linear-gradient(${tint}, ${tint}), var(--board-card)` : "var(--board-card)" }}
      onClick={onOpen}
    >
      <span className="flex min-w-0 items-center gap-1.5 text-[13px] leading-[18px] font-medium text-tilde-muted">
        <RunDot run={issue.run} />
        <span className="shrink-0">{issue.key}</span>
        {issue.issue && issue.issue.key !== issue.key && (
          <span className="flex shrink-0 items-center gap-1" title={`Tracked as ${issue.issue.key}`}>
            <BrandIcon name={issue.issue.system} className="size-3" />
            {issue.issue.key}
          </span>
        )}
        <span aria-hidden="true" className="shrink-0 text-tilde-muted/60">
          ›
        </span>
        <span className="min-w-0 flex-1 truncate">{groupOf(issue)}</span>
        <span className="flex shrink-0 items-center ps-1">
          {issue.reporter && <Avatar name={issue.reporter} />}
          {issue.agent && (
            <span role="img" aria-label={`Agent ${issue.agent}`} title={`Agent: ${issue.agent}`} className="-ms-1 inline-flex rounded-full shadow-[0_0_0_2px_var(--board-avatar-ring)] first:ms-0">
              <AgentAvatar id={issue.agent} size={22} />
            </span>
          )}
        </span>
      </span>
      <span className="flex flex-wrap items-center gap-1.5">
        {issue.severity && <Priority severity={issue.severity} />}
        <TypePill type={issue.type} origin={issue.typeOrigin} className="h-[22px] px-2.5 text-[12px]" />
        <Tag title={issue.chat ? `via Ash in ${issue.chat.channel === "slack" ? "Slack" : "the app"}${issue.reporter ? `, for ${issue.reporter}` : ""}` : undefined}>
          <SourceMark issue={issue} />
          {issue.chat ? `Ash · ${issue.chat.channel === "slack" ? "Slack" : "App"}` : sources[issue.source].label}
        </Tag>
      </span>
      <span className="flex flex-col gap-[5px]">
        <span className="line-clamp-2 text-sm leading-5 font-medium text-tilde-ink" title={issue.title}>
          {issue.title}
        </span>
        <span className="text-[13px] leading-[18px] font-medium text-tilde-muted">{dateLine(issue)}</span>
      </span>
    </button>
  );
}

export function Column({ label, hint, visible, total, loading, children }: { label: string; hint: string; visible: number; total: number; loading: boolean; children: ReactNode }) {
  return (
    <section aria-label={label} className="flex min-h-0 w-[273px] shrink-0 flex-col overflow-hidden rounded-[20px] bg-[var(--board-column)] pt-3 min-[1441px]:w-auto min-[1441px]:min-w-[273px] min-[1441px]:flex-1">
      <header className="flex h-5 shrink-0 items-center justify-between px-3" title={hint}>
        <span className="flex min-w-0 items-center gap-1.5 text-sm leading-5 font-medium">
          <h2 className="truncate text-tilde-ink">{label}</h2>
          <span className="text-tilde-muted tabular-nums" aria-label={`${visible} of ${total} shown`}>
            {loading ? "…" : `${visible}/${total}`}
          </span>
        </span>
      </header>
      <div className="mt-2.5 flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto px-1.5 pb-1.5 [scrollbar-width:thin]">{children}</div>
    </section>
  );
}
