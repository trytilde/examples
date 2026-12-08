// The board's reads (`watchBoard`, `watchIssue`: ../../reads.ts) as the contract delivers them
// (int64 as bigint, absent for null), and how they become the cards the board draws.
import type { AgentThread, CodeRef, FactoryIssue, IncidentRef, IssueRef, IssueSource, PullRef, RunStatus, TypeOrigin, WikiRef } from "./factory.tsx";
import { lifecycleAgents } from "./factory.tsx";
import type { IssueState, IssueType, Stage } from "../../lifecycle.ts";

export type BoardRow = {
  id: string;
  kind: string;
  key: string;
  source: string;
  title: string;
  url?: string;
  repo: string;
  project?: string;
  state: string;
  awaiting?: string;
  type: string;
  typeOrigin: string;
  typeLabel?: string;
  severity?: string;
  labels: string[];
  reporter?: string;
  channel?: string;
  place?: string;
  tracker?: { system: string; key: string; url?: string };
  run: string;
  agent?: string;
  activity?: string;
  threadId?: string;
  pull?: { id: string; number: bigint; state: string; draft: boolean; url: string; checks: string; review: string };
  events?: number;
  createdAt: string;
  updatedAt: string;
};

export type IssueDetail = {
  row?: BoardRow;
  description?: string;
  attachments: string[];
  plan?: string;
  reason?: string;
  note?: string;
  duplicateOf?: string;
  issue?: string;
  runs: { id: string; stage: string; attempt: bigint; thread: string; status: string; activity?: string; decision?: string; summary?: string }[];
  references: { id: string; kind: string; target: string; title: string; line?: number; url: string; relation?: string }[];
  incidents: { id: string; source: string; key: string; title: string; url?: string; state: string; lastSeen: string; primary: boolean }[];
  conversation: { speaker: string; name: string; text: string; at: string }[];
};

/** A card from a row of the board. An issue made in Tilde is `board` when a person made it there, `chat` when Ash filed it. */
export function fromRow(row: BoardRow): FactoryIssue {
  const chat = row.channel === "app" || row.channel === "slack" ? { channel: row.channel as "app" | "slack", place: row.place ?? "", transcript: [] } : undefined;
  return {
    id: row.id,
    kind: row.kind as "issue" | "incident",
    key: row.key,
    issue: row.tracker && { system: row.tracker.system as "linear" | "github", key: row.tracker.key, url: row.tracker.url ?? "" },
    title: row.title,
    source: (row.source === "tilde" ? (chat ? "chat" : "board") : row.source) as IssueSource,
    url: row.url,
    project: row.project,
    repo: row.repo,
    state: row.state as IssueState,
    awaiting: row.awaiting as Stage | undefined,
    type: row.type as IssueType,
    typeOrigin: row.typeOrigin as TypeOrigin,
    typeLabel: row.typeLabel,
    severity: row.severity,
    labels: row.labels,
    reporter: row.reporter,
    chat,
    run: row.run as RunStatus,
    agent: row.agent,
    activity: row.activity,
    threadId: row.threadId,
    pull: row.pull && { number: Number(row.pull.number), state: row.pull.state as "open" | "merged" | "closed", draft: row.pull.draft, url: row.pull.url, checks: row.pull.checks, review: row.pull.review },
    events: row.events,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

const repoOf = (target: string) => target.split("#")[0].split("/").pop() ?? target;

/** The card with everything its panel shows: each agent's latest thread, the references by kind, its incidents and the chat it was filed from. */
export function withDetail(issue: FactoryIssue, detail: IssueDetail): FactoryIssue {
  const agentThreads: AgentThread[] = lifecycleAgents.flatMap((a) => {
    const run = detail.runs.filter((r) => r.stage === a.stage).at(-1);
    return run ? [{ agent: a.id, threadId: run.thread, working: run.status === "running", summary: run.summary }] : [];
  });
  const of = (kind: string) => detail.references.filter((r) => r.kind === kind);
  const codeRefs: CodeRef[] = of("code").map((r) => ({ host: "github", repo: repoOf(r.target), path: r.title, line: r.line, url: r.url }));
  const wikiRefs: WikiRef[] = of("wiki").map((r) => ({ folder: r.target, page: r.title, url: r.url }));
  const pullRefs: PullRef[] = of("pull_request").map((r) => ({ host: "github", repo: repoOf(r.target), number: Number(r.target.split("#")[1] ?? 0), title: r.title, url: r.url, relation: r.relation as PullRef["relation"] }));
  const relatedIssues: IssueRef[] = of("issue").map((r) => ({ system: /^linear:|^[A-Z][A-Z0-9]*-\d+$/.test(r.target) ? "linear" : "github", key: r.target.replace(/^(linear|github|tilde):/, ""), title: r.title, url: r.url, relation: r.relation as IssueRef["relation"] }));
  const relatedIncidents: IncidentRef[] = detail.incidents.map((n) => ({ source: n.source as "sentry" | "cloudwatch", key: n.key, title: n.title, url: n.url ?? "", state: n.state as IncidentRef["state"], lastSeen: n.lastSeen }));
  return {
    ...issue,
    description: detail.description,
    attachments: detail.attachments.map((url) => ({ url })),
    plan: detail.plan,
    reason: detail.reason ?? detail.note,
    agentThreads,
    codeRefs,
    wikiRefs,
    pullRefs,
    relatedIssues,
    relatedIncidents,
    chat: issue.chat && { ...issue.chat, transcript: detail.conversation.map((l) => ({ from: l.speaker as "person" | "ash", name: l.name, text: l.text, at: l.at })) },
  };
}
