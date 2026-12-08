/** @jsxImportSource react */
// The factory's work as the board shows it: a card per issue, whichever tracker it came from or
// made in Tilde, and per incident not yet attached to one, with the stage run, pull request and
// references on it. ./board.ts builds it from the ontology's reads; the lifecycle
// itself (states, stages, roles) is the ontology's (../../lifecycle.ts).
import { type Brand, BrandIcon } from "./brands.tsx";
import { cx } from "./ui.tsx";
import { type IssueState, type IssueType, type Role, roles, type Stage as AgentStage, stages as agentStages } from "../../lifecycle.ts";

export type { IssueState, IssueType };

/** A column of the board: every state but Cancelled. */
export type Stage = Exclude<IssueState, "cancelled">;

/** The lifecycle, in board order. Cancelled sits apart: it is a way out, not a step. */
export const stages: { id: Stage; label: string; hint: string }[] = [
  { id: "intake", label: "Intake", hint: "New issues and incidents from every source, not yet looked at" },
  { id: "triage", label: "Triage", hint: "Being classified, prioritised and deduplicated" },
  { id: "planning", label: "Planning", hint: "An agent's plan, written and waiting to be agreed" },
  { id: "in_progress", label: "In progress", hint: "An agent is building the fix or feature" },
  { id: "review", label: "Review", hint: "Pull request open: review, checks, merge" },
  { id: "monitoring", label: "Monitoring", hint: "Merged; watched for a regression" },
  { id: "done", label: "Done", hint: "Resolved" },
];

export const stateLabel = (state: IssueState) => (state === "cancelled" ? "Cancelled" : stages.find((s) => s.id === state)!.label);

/** `chat`: Ash filed it from a conversation. `board`: a person made it on the board itself. */
export type IssueSource = "linear" | "github" | "sentry" | "cloudwatch" | "chat" | "board";
/** Where an issue's type came from: its source's labels (or the source itself: Sentry means bug), the classifier, or a person correcting it. */
export type TypeOrigin = "source" | "classifier" | "person";
/** The run of the agent step the issue is in. */
export type RunStatus = "idle" | "running" | "needs_you" | "blocked" | "failed" | "done";

/** What agents attach while triaging: code, agent-wiki pages and related pull requests. */
export type CodeRef = { host: Brand; repo: string; path: string; line?: number; url: string };
/** `folder` is the wiki's folder: a repository's, or "Shared". */
export type WikiRef = { folder: string; page: string; url: string };
export type PullRef = { host: Brand; repo: string; number: number; title: string; url: string; relation?: "introduced" | "related" };

/** The agents an issue passes through, in lifecycle order. */
export type AgentRole = Role;
export const lifecycleAgents: { id: AgentRole; name: string; stage: AgentStage }[] = agentStages.map((stage) => {
  const id = roles[stage];
  return { id, name: id.charAt(0).toUpperCase() + id.slice(1), stage };
});
export const stageLabel = (stage: string) => stages.find((s) => s.id === stage)?.label ?? stage;
/** An agent's latest thread on the issue (the board opens it as a chat); an agent without one has not run on it. */
export type AgentThread = { agent: AgentRole; threadId: string; working?: boolean; summary?: string };

/** The tracker issue (Linear or GitHub) a row is worked under. A Linear or GitHub item is its own;
 * a Sentry or CloudWatch incident has none until triage creates or links one. */
export type TrackerRef = { system: "linear" | "github"; key: string; url: string };

/** A related Sentry issue or CloudWatch alarm. */
export type IncidentRef = { source: "sentry" | "cloudwatch"; key: string; title: string; url: string; state: "firing" | "unresolved" | "resolved"; lastSeen: string };
/** A related tracker issue; `tracker` is the one an incident is worked under. */
export type IssueRef = { system: "linear" | "github"; key: string; title: string; url: string; relation?: "tracker" | "duplicate" | "blocks" | "related" };

export type ChatLine = { from: "person" | "ash"; name: string; text: string; at: string };

export type FactoryIssue = {
  id: string;
  /** An incident triage has not attached to an issue yet shows as a card of its own. */
  kind?: "issue" | "incident";
  /** The stage whose agent it waits for, when the next agent has not picked it up. */
  awaiting?: AgentStage;
  /** Why it last moved: an agent's reason for sending it back, a person's note. */
  reason?: string;
  /** The Planner's plan, in Markdown. */
  plan?: string;
  /** The source's key: ENG-412, acme/api#88, a Sentry short id (ACME-API-1F3), a CloudWatch alarm
   * (alb-5xx-high); issues made in Tilde get the factory's own (FAC-12). */
  key: string;
  issue?: TrackerRef;
  title: string;
  /** Markdown. */
  description?: string;
  /** Links attached when the issue was filed (screenshots, docs, recordings). */
  attachments?: { url: string; label?: string }[];
  source: IssueSource;
  url?: string;
  /** The project the issue's repository belongs to, when the tenant groups repositories. */
  project?: string;
  repo: string;
  state: IssueState;
  type: IssueType;
  typeOrigin: TypeOrigin;
  /** The source label the type was read from, e.g. `bug` or `Type: Feature`. */
  typeLabel?: string;
  /** Bugs only. */
  severity?: string;
  labels: string[];
  /** Who reported it at its source, or who asked Ash. Monitors (Sentry, CloudWatch) have none. */
  reporter?: string;
  /** Chat issues: where the conversation with Ash happened, and the conversation. */
  chat?: { channel: "slack" | "app"; place: string; transcript: ChatLine[] };
  run: RunStatus;
  agent?: string;
  activity?: string;
  threadId?: string;
  pull?: { number: number; state: "open" | "merged" | "closed"; draft?: boolean; url?: string; checks: string; review: string };
  agentThreads?: AgentThread[];
  events?: number;
  relatedIncidents?: IncidentRef[];
  relatedIssues?: IssueRef[];
  codeRefs?: CodeRef[];
  wikiRefs?: WikiRef[];
  pullRefs?: PullRef[];
  createdAt: string;
  updatedAt: string;
};

export const types: { id: IssueType; label: string; dot: string }[] = [
  { id: "bug", label: "Bug", dot: "bg-tilde-critical" },
  { id: "feature", label: "Feature request", dot: "bg-tilde-series-1" },
  { id: "task", label: "Task", dot: "bg-tilde-muted/60" },
  { id: "question", label: "Question", dot: "bg-tilde-series-5" },
  { id: "incident", label: "Incident", dot: "bg-tilde-series-2" },
  { id: "chore", label: "Chore", dot: "bg-tilde-series-3" },
];

/** Each type's pill: a soft tint, strong text; `light-dark()` keeps both readable in dark mode. */
const pills: Record<IssueType, { word: string; className: string }> = {
  bug: { word: "bug", className: "bg-[light-dark(#ffe2e2,rgb(90_12_22/0.65))] text-[light-dark(#b3202e,#ff9393)]" },
  feature: { word: "feature", className: "bg-[light-dark(#ede5ff,rgb(48_22_96/0.65))] text-[light-dark(#6a2fd4,#c7aeff)]" },
  task: { word: "task", className: "bg-[light-dark(#ececec,rgb(64_64_64/0.6))] text-[light-dark(#3f3f3f,#dcdcdc)]" },
  question: { word: "question", className: "bg-[light-dark(#fef0c3,rgb(74_44_4/0.65))] text-[light-dark(#8a4a06,#fcd34d)]" },
  incident: { word: "incident", className: "bg-[light-dark(#ffe6cf,rgb(80_30_4/0.65))] text-[light-dark(#b9420b,#fdba74)]" },
  chore: { word: "chore", className: "bg-[light-dark(#e9edf2,rgb(40_48_60/0.65))] text-[light-dark(#4b5565,#c8d0db)]" },
};

/** The type as a coloured pill (table and cards); a classifier's guess carries a small "auto". */
export function TypePill({ type, origin, className }: { type: IssueType; origin: TypeOrigin; className?: string }) {
  const t = types.find((x) => x.id === type)!;
  const pill = pills[type];
  return (
    <span
      className={cx("inline-flex h-5 shrink-0 items-center gap-1 rounded-full px-2 text-[11px] leading-none font-semibold whitespace-nowrap", pill.className, className)}
      title={origin === "classifier" ? `${t.label}, set by the classifier: check it` : origin === "person" ? `${t.label}, set by a person` : `${t.label}, from the source's labels`}
    >
      {pill.word}
      {origin === "classifier" && <span className="text-[9px] font-medium tracking-wide uppercase opacity-70">auto</span>}
    </span>
  );
}

export const sources: Record<IssueSource, { label: string; brand: Brand }> = {
  linear: { label: "Linear", brand: "linear" },
  github: { label: "GitHub", brand: "github" },
  sentry: { label: "Sentry", brand: "sentry" },
  cloudwatch: { label: "CloudWatch", brand: "cloudwatch" },
  chat: { label: "Tilde", brand: "tilde" },
  board: { label: "Tilde", brand: "tilde" },
};

/** The source filter's options: chat splits by where it happened (Slack, or Tilde itself, with board tickets). */
export const sourceFilters: { value: string; label: string; brand: Brand }[] = [
  { value: "linear", label: "Linear", brand: "linear" },
  { value: "github", label: "GitHub", brand: "github" },
  { value: "sentry", label: "Sentry", brand: "sentry" },
  { value: "cloudwatch", label: "CloudWatch", brand: "cloudwatch" },
  { value: "slack", label: "Slack", brand: "slack" },
  { value: "tilde", label: "Tilde", brand: "tilde" },
];

export const sourceKey = (issue: Pick<FactoryIssue, "source" | "chat">) => (issue.chat?.channel === "slack" ? "slack" : issue.source === "chat" || issue.source === "board" ? "tilde" : issue.source);

/** The card's group label: the project, else the repository. */
export const groupOf = (issue: Pick<FactoryIssue, "project" | "repo">) => issue.project ?? (issue.repo || "No repository");

export const channelName = (channel: "slack" | "app") => (channel === "slack" ? "Slack" : "the app");

/** Where an issue came from as a small square mark; the label is its title. */
export function SourceMark({ issue }: { issue: Pick<FactoryIssue, "source" | "chat"> }) {
  const key = sourceKey(issue);
  const brand = sourceFilters.find((f) => f.value === key)!.brand;
  const label = issue.chat ? `Created by Ash in ${channelName(issue.chat.channel)}` : sources[issue.source].label;
  return (
    <span role="img" aria-label={label} title={label} className="inline-flex size-4 shrink-0 items-center justify-center">
      <BrandIcon name={brand} className="size-3.5" />
    </span>
  );
}

/** Type and severity glyphs (lucide's paths) for the filters. */
const typeGlyphs: Record<IssueType, string> = {
  bug: "M8 2l1.9 1.9M16 2l-1.9 1.9M9 7.1V6a3 3 0 1 1 6 0v1.1M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6zM12 20v-9M6.5 13H3M21 13h-3.5M6 9l-2.5-2M18 9l2.5-2M6 17l-3 2M18 17l3 2",
  feature: "M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2zM5 3v4M3 5h4M19 17v4M17 19h4",
  task: "M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11",
  question: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01",
  incident: "M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01",
  chore: "M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9l-3.8 3.8z",
};
const typeColours: Record<IssueType, string> = {
  bug: "text-tilde-critical",
  feature: "text-tilde-series-1",
  task: "text-tilde-muted",
  question: "text-tilde-series-5",
  incident: "text-tilde-series-2",
  chore: "text-tilde-series-3",
};

export function TypeIcon({ type, className }: { type: IssueType; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={cx("size-3.5 shrink-0", typeColours[type], className)}>
      <path d={typeGlyphs[type]} />
    </svg>
  );
}

/** P0 to P3 as a small square in the priority chips' colours. */
const severityIconColours: Record<string, string> = {
  P0: "bg-[light-dark(#ffccd3,rgb(77_2_24))] text-[light-dark(#a50036,#ff2056)]",
  P1: "bg-[light-dark(#ffd6a7,rgb(68_19_6))] text-[light-dark(#9f2d00,#ff6900)]",
  P2: "bg-[light-dark(#fff085,rgb(67_32_4))] text-[light-dark(#894b00,#f0b100)]",
  P3: "bg-[light-dark(#bedbff,rgb(22_36_86))] text-[light-dark(#193cb8,#8ec5ff)]",
};
export function SeverityIcon({ severity, className }: { severity: string; className?: string }) {
  return (
    <span aria-hidden="true" className={cx("inline-flex h-3.5 min-w-3.5 shrink-0 items-center justify-center rounded-[4px] px-0.5 font-mono text-[7px] leading-none font-bold", severityIconColours[severity] ?? "bg-tilde-line text-tilde-muted", className)}>
      {severity === "none" ? "–" : severity}
    </span>
  );
}

/** "via Ash in Slack · Priya" for a chat issue, else the reporter at the source. */
export function origin(issue: FactoryIssue) {
  if (issue.chat) return `via Ash in ${channelName(issue.chat.channel)}${issue.reporter ? ` · ${issue.reporter}` : ""}`;
  return issue.reporter ? `${sources[issue.source].label} · ${issue.reporter}` : sources[issue.source].label;
}

export const runLabels: Record<RunStatus, string> = {
  idle: "No agent working",
  running: "Agent working",
  needs_you: "Needs you",
  blocked: "Blocked",
  failed: "Failed",
  done: "Agent finished",
};

/** The run status as one dot: spinning while an agent works, pulsing when it needs a person, hollow when idle. */
export function RunDot({ run }: { run: RunStatus }) {
  const label = runLabels[run];
  const body =
    run === "running" ? (
      <span className="block size-2.5 animate-spin rounded-full border-[1.5px] border-tilde-accent border-t-transparent" />
    ) : run === "needs_you" ? (
      <span className="relative flex size-2.5 items-center justify-center">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-tilde-series-4 opacity-60" />
        <span className="relative size-2 rounded-full bg-tilde-series-4" />
      </span>
    ) : run === "idle" ? (
      <span className="block size-2 rounded-full border border-tilde-muted/50" />
    ) : (
      <span className={cx("block size-2 rounded-full", run === "blocked" ? "bg-tilde-series-2" : run === "failed" ? "bg-tilde-critical" : "bg-tilde-good")} />
    );
  return (
    <span role="img" aria-label={label} title={label} className="inline-flex size-3 shrink-0 items-center justify-center">
      {body}
    </span>
  );
}
