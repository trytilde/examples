// The view-less reads behind the spaces (./spaces) and the agents, one per thing they need.
// realtime.ts keeps each space's read live with a realtime view over the same spec. Every read
// is a lookup in the tables the models keep (grids.ts) or in an object (`"StageRun"`, by API
// name, its camelCase properties quoted); none joins or classifies per request. One factory per
// runtime and every member sees all of it, so no read scopes rows by principal; Cedar decides
// who may call each (policies.ts).
import { z } from "zod";
import { type LakeReadCtx, read } from "@trytilde/ontology";
import { ConversationLine, Factory, NativeIssue, Repository, StageSettings, TrackerMapping } from "./factory.ts";
import { GridQuery, type Grid, gridPage, page } from "./grid.ts";
import { boardRows, pullGrid, threadGrid } from "./grids.ts";
import { Incident } from "./incident.ts";
import { Issue, Reference, StageRun } from "./issue.ts";
import { issueTypes, runStatuses, severities, stages, states } from "./lifecycle.ts";
import { isoTime } from "./lib.ts";
import { Check, Finding, Review } from "./pull-request.ts";

/** A view-less read's spec, kept apart from `read(...)` so a realtime view can reuse it whole. */
type LakeSpec<I extends z.ZodType, O extends z.ZodType> = {
  description: string;
  input: I;
  output: O;
  reads: Parameters<typeof read>[1]["reads"];
  handler: (args: { input: z.infer<I>; ctx: LakeReadCtx }) => z.input<O> | Promise<z.input<O>>;
};
const lakeSpec = <I extends z.ZodType, O extends z.ZodType>(spec: LakeSpec<I, O>) => spec;

const ts = z.string();
const Verdict = z.enum(["approved", "changes_requested", "pending"]);
type Kind = Grid["columns"][string]["kind"];
const camel = (column: string) => column.replace(/_(\w)/g, (_, c: string) => c.toUpperCase());

/** A grid over a table: its columns by kind (`?` marks one that may be NULL), each a row field in camelCase, times as RFC 3339. */
function grid(table: string, status: string, columns: Record<string, Kind | `${Kind}?`>): Grid {
  const entries = Object.entries(columns).map(([column, kind]) => ({ column, kind: kind.replace("?", "") as Kind, nullable: kind.endsWith("?") }));
  return {
    table,
    status,
    select: entries.map((c) => `${c.kind === "time" ? isoTime(c.column) : c.column} AS "${camel(c.column)}"`).join(", "),
    columns: Object.fromEntries(entries.map((c) => [camel(c.column), c])),
  };
}

// ------------------------------------------------------------------ the board

const Pull = z.object({
  id: z.string(),
  number: z.number().int(),
  state: z.enum(["open", "merged", "closed"]),
  draft: z.boolean(),
  url: z.string(),
  checks: z.enum(["passing", "failing", "pending"]),
  review: Verdict,
});

export const BoardRow = z.object({
  id: z.string(),
  kind: z.enum(["issue", "incident"]),
  key: z.string(),
  source: z.enum(["linear", "github", "tilde", "sentry", "cloudwatch"]),
  title: z.string(),
  url: z.string().nullable(),
  repo: z.string(),
  project: z.string().nullable(),
  state: z.enum(states),
  awaiting: z.enum(stages).nullable(),
  type: z.enum(issueTypes),
  typeOrigin: z.enum(["source", "classifier", "person"]),
  typeLabel: z.string().nullable(),
  severity: z.enum(severities).nullable(),
  labels: z.array(z.string()),
  reporter: z.string().nullable(),
  channel: z.enum(["board", "app", "slack"]).nullable(),
  place: z.string().nullable(),
  tracker: z.object({ system: z.enum(["linear", "github"]), key: z.string(), url: z.string().nullable() }).nullable(),
  run: z.enum(["idle", ...runStatuses]),
  agent: z.string().nullable(),
  activity: z.string().nullable(),
  threadId: z.string().nullable(),
  pull: Pull.nullable(),
  events: z.number().nullable(),
  createdAt: ts,
  updatedAt: ts,
});
type BoardRow = z.infer<typeof BoardRow>;

const boardSelect = `b.id, b.kind, b.key, b.source, b.title, b.url, b.repo, b.project, b.state, b.awaiting, b.type, b.type_origin AS "typeOrigin",
  b.type_label AS "typeLabel", b.severity, to_jsonb(b.labels) AS labels, b.reporter, b.channel, b.place,
  CASE WHEN b.tracker_key IS NOT NULL THEN jsonb_build_object('system', b.tracker_system, 'key', b.tracker_key, 'url', b.tracker_url) END AS tracker,
  b.run, b.agent, b.activity, b.thread_id AS "threadId",
  CASE WHEN p.id IS NOT NULL THEN jsonb_build_object('id', p.id, 'number', p.number, 'state', p.state, 'draft', p.draft, 'url', p.url, 'checks', p.checks, 'review', p.review) END AS pull,
  b.events, ${isoTime("b.created_at")} AS "createdAt", ${isoTime("b.updated_at")} AS "updatedAt"`;
const boardFrom = `board_rows b LEFT JOIN pull_grid p ON p.id = b.pull_request`;

/**
 * Someone Tilde cannot name a person for, talking to an agent: the agent on its own (no actor)
 * in a conversation (`thread`) no routine started (policies.ts `unlinked`). The reads such a
 * caller keeps (progress) leave out incidents (production errors can carry customer data) and
 * the conversations issues were filed from.
 */
export const unlinked = (ctx: LakeReadCtx) =>
  ctx.principal.sub.startsWith("agent:") && ctx.principal.act.length === 0 && !!ctx.principal.attrs.thread && !ctx.principal.attrs.routine;

/** How long a finished card stays on the board. */
const DONE_DAYS = 7;

export const listBoardSpec = lakeSpec({
  description: "The board: every open issue and unattached incident, and those finished or cancelled in the last week, newest first.",
  input: z.object({ limit: z.number().int().min(1).max(2000).default(1000) }),
  output: z.object({ rows: z.array(BoardRow) }),
  reads: [boardRows, pullGrid],
  handler: async ({ input, ctx }) => ({
    rows: await ctx.lake.query<BoardRow>(
      `SELECT ${boardSelect} FROM ${boardFrom}
       WHERE (b.state NOT IN ('done', 'cancelled') OR b.updated_at >= now() - interval '${DONE_DAYS} days')${unlinked(ctx) ? " AND b.kind = 'issue'" : ""}
       ORDER BY b.updated_at DESC, b.id LIMIT $1`,
      input.limit,
    ),
  }),
});
export const listBoard = read("listBoard", { kind: "read", ...listBoardSpec });

const Run = z.object({
  id: z.string(),
  stage: z.enum(stages),
  attempt: z.number().int(),
  thread: z.string(),
  status: z.enum(runStatuses),
  activity: z.string().nullable(),
  decision: z.string().nullable(),
  summary: z.string().nullable(),
  startedAt: ts,
  endedAt: ts.nullable(),
});
const Ref = z.object({
  id: z.string(),
  kind: z.enum(["code", "wiki", "pull_request", "issue"]),
  target: z.string(),
  title: z.string(),
  line: z.number().nullable(),
  url: z.string(),
  relation: z.string().nullable(),
});
const RelatedIncident = z.object({ id: z.string(), source: z.enum(["sentry", "cloudwatch"]), key: z.string(), title: z.string(), url: z.string().nullable(), state: z.enum(["firing", "unresolved", "resolved"]), lastSeen: ts, primary: z.boolean() });
const Line = z.object({ speaker: z.enum(["person", "ash"]), name: z.string(), text: z.string(), at: ts });

export const getIssueSpec = lakeSpec({
  description:
    "One card of the board by its id (an issue's key, `github:owner/repo#5`, or an incident's, `sentry:123`), with everything on it: the description, the plan, why it last moved, each stage's runs with their threads, the references agents attached, its incidents, and the chat it was filed from.",
  input: z.object({ id: z.string() }),
  output: z
    .object({
      row: BoardRow,
      description: z.string().nullable(),
      attachments: z.array(z.string()),
      plan: z.string().nullable(),
      reason: z.string().nullable(),
      note: z.string().nullable(),
      duplicateOf: z.string().nullable(),
      /** An incident's issue, once triage attached it. */
      issue: z.string().nullable(),
      monitoringUntil: ts.nullable(),
      runs: z.array(Run),
      references: z.array(Ref),
      incidents: z.array(RelatedIncident),
      conversation: z.array(Line),
    })
    .nullable(),
  reads: [boardRows, pullGrid, Issue, Incident, StageRun, Reference, NativeIssue, ConversationLine],
  handler: async ({ input, ctx }) => {
    const [row] = await ctx.lake.query<BoardRow>(`SELECT ${boardSelect} FROM ${boardFrom} WHERE b.id = $1`, input.id);
    const restricted = unlinked(ctx);
    if (row?.kind !== "issue") {
      if (restricted) return null;
      // An attached incident is no card; agents still read it by its key.
      const [n] = await ctx.lake.query<{ title: string; detail: string | null; note: string | null; issue: string | null; thread: string | null; status: z.infer<typeof Run>["status"] | null; activity: string | null; attempt: number | null; at: string | null }>(
        `SELECT title, detail, note, issue, "triageThread" AS thread, "triageStatus" AS status, "triageActivity" AS activity, attempt, ${isoTime('"triagedAt"')} AS at FROM "Incident" WHERE "incidentKey" = $1`,
        input.id,
      );
      if (!n) return null;
      const shown: BoardRow = row ?? { ...(await incidentAsRow(ctx, input.id))! };
      const runs = n.thread ? [{ id: `${input.id}|triage`, stage: "triage" as const, attempt: n.attempt ?? 0, thread: n.thread, status: n.status ?? ("running" as const), activity: n.activity, decision: null, summary: n.note, startedAt: n.at ?? shown.createdAt, endedAt: n.at }] : [];
      return { row: shown, description: n.detail, attachments: [], plan: null, reason: null, note: n.note, duplicateOf: null, issue: n.issue, monitoringUntil: null, runs, references: [], incidents: [], conversation: [] };
    }
    const [issue] = await ctx.lake.query<{ description: string | null; plan: string | null; reason: string | null; duplicateOf: string | null; monitoringUntil: string | null; native: string | null }>(
      `SELECT description, plan, "stateReason" AS reason, "duplicateOf", ${isoTime('"monitoringUntil"')} AS "monitoringUntil", "nativeIssue" AS native FROM "Issue" WHERE "issueKey" = $1`,
      input.id,
    );
    const [runs, references, incidents, native, conversation] = await Promise.all([
      ctx.lake.query<z.infer<typeof Run>>(
        `SELECT "runId" AS id, stage, attempt, thread, status, activity, decision, summary, ${isoTime('"startedAt"')} AS "startedAt", ${isoTime('"endedAt"')} AS "endedAt"
         FROM "StageRun" WHERE issue = $1 ORDER BY attempt, "startedAt"`,
        input.id,
      ),
      ctx.lake.query<z.infer<typeof Ref>>(`SELECT "referenceId" AS id, kind, target, title, line, url, relation FROM "Reference" WHERE issue = $1 ORDER BY kind, "addedAt"`, input.id),
      ctx.lake.query<z.infer<typeof RelatedIncident>>(
        `SELECT "incidentKey" AS id, source, "externalKey" AS key, title, url, "sourceState" AS state, ${isoTime('"lastSeen"')} AS "lastSeen", coalesce("primary", false) AS "primary"
         FROM "Incident" WHERE issue = $1 AND status = 'attached' ORDER BY "lastSeen" DESC`,
        input.id,
      ),
      issue?.native ? ctx.lake.query<{ attachments: string[] | null }>(`SELECT to_jsonb(attachments) AS attachments FROM "NativeIssue" WHERE "nativeId" = $1`, issue.native) : [],
      issue?.native
        ? ctx.lake.query<z.infer<typeof Line>>(`SELECT speaker, name, text, ${isoTime('"at"')} AS at FROM "ConversationLine" WHERE issue = $1 ORDER BY position`, issue.native)
        : [],
    ]);
    return {
      row,
      description: issue?.description ?? null,
      attachments: native[0]?.attachments ?? [],
      plan: issue?.plan ?? null,
      reason: issue?.reason ?? null,
      note: null,
      duplicateOf: issue?.duplicateOf ?? null,
      issue: null,
      monitoringUntil: issue?.monitoringUntil ?? null,
      runs,
      references,
      incidents: restricted ? [] : incidents,
      conversation: restricted ? [] : conversation,
    };
  },
});
export const getIssue = read("getIssue", { kind: "read", ...getIssueSpec });

/** An attached incident in a card's shape, for `getIssue` (the board no longer lists it). */
async function incidentAsRow(ctx: LakeReadCtx, id: string): Promise<BoardRow | undefined> {
  const [row] = await ctx.lake.query<BoardRow>(
    `SELECT "incidentKey" AS id, 'incident' AS kind, "externalKey" AS key, source, title, url, coalesce(split_part("sourceRepository", '/', 2), '') AS repo, NULL AS project,
            'done' AS state, NULL AS awaiting, 'incident' AS type, 'source' AS "typeOrigin", NULL AS "typeLabel", severity, '[]'::jsonb AS labels,
            NULL AS reporter, NULL AS channel, NULL AS place, NULL AS tracker, 'done' AS run, 'Triager' AS agent, NULL AS activity, "triageThread" AS "threadId", NULL AS pull,
            events, ${isoTime('"firstSeen"')} AS "createdAt", ${isoTime('"lastSeen"')} AS "updatedAt"
     FROM "Incident" WHERE "incidentKey" = $1`,
    id,
  );
  return row;
}

// ------------------------------------------------------------------ what agents look up

const Found = z.object({ id: z.string(), kind: z.enum(["issue", "incident"]), key: z.string(), source: z.string(), title: z.string(), url: z.string().nullable(), repo: z.string(), state: z.enum(states), type: z.string(), severity: z.string().nullable(), updatedAt: ts });

export const findIssues = read("findIssues", {
  kind: "read",
  description:
    "Search the factory's issues and unattached incidents by words of their key, title, repository, reporter or labels (each word a prefix, all required), optionally in one `state` or `repo`. For finding a duplicate, the tracker issue an incident belongs to, or what is in flight.",
  input: z.object({ text: z.string().max(500).default(""), state: z.enum(states).optional(), repo: z.string().optional(), limit: z.number().int().min(1).max(100).default(25) }),
  output: z.object({ rows: z.array(Found) }),
  reads: [boardRows],
  handler: async ({ input, ctx }) => {
    const words = (input.text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).map((word) => `${word}:*`).join(" & ");
    const params: (string | number)[] = [];
    const p = (value: string | number) => `$${params.push(value)}`;
    const clauses = [unlinked(ctx) ? "kind = 'issue'" : "true"];
    if (words) clauses.push(`to_tsvector('simple', search) @@ to_tsquery('simple', ${p(words)})`);
    if (input.state) clauses.push(`state = ${p(input.state)}`);
    if (input.repo) clauses.push(`repo = ${p(input.repo.split("/").pop()!)}`);
    return {
      rows: await ctx.lake.query<z.infer<typeof Found>>(
        `SELECT id, kind, key, source, title, url, repo, state, type, severity, ${isoTime("updated_at")} AS "updatedAt" FROM board_rows
         WHERE ${clauses.join(" AND ")} ORDER BY updated_at DESC LIMIT ${p(input.limit)}`,
        ...params,
      ),
    };
  },
});

const FoundIncident = z.object({ id: z.string(), source: z.string(), key: z.string(), title: z.string(), detail: z.string().nullable(), url: z.string().nullable(), scope: z.string(), repository: z.string().nullable(), state: z.string(), status: z.string().nullable(), issue: z.string().nullable(), events: z.number().nullable(), firstSeen: ts, lastSeen: ts });
const Monitored = z.object({ issue: z.string(), key: z.string(), title: z.string(), repository: z.string().nullable(), pullRequest: z.string().nullable(), mergedAt: ts.nullable(), until: ts.nullable(), due: z.boolean() });

export const findIncidents = read("findIncidents", {
  kind: "read",
  description:
    "Incidents, newest activity first: those attached to an issue (`issue`, its key), of a repository (`repository`, `owner/name`), seen since a time (`since`), or matching words of their key, title or scope. For relating incidents during triage and for watching a merged change.",
  input: z.object({ issue: z.string().optional(), repository: z.string().optional(), since: z.iso.datetime().optional(), text: z.string().max(200).optional(), limit: z.number().int().min(1).max(100).default(25) }),
  output: z.object({ rows: z.array(FoundIncident) }),
  reads: [Incident],
  handler: async ({ input, ctx }) => {
    const params: (string | number)[] = [];
    const p = (value: string | number) => `$${params.push(value)}`;
    const clauses = ["true"];
    if (input.issue) clauses.push(`issue = ${p(input.issue)}`);
    if (input.repository) clauses.push(`"sourceRepository" = ${p(input.repository)}`);
    if (input.since) clauses.push(`"lastSeen" >= ${p(input.since)}::timestamptz`);
    if (input.text) clauses.push(`strpos(lower(concat_ws(' ', "externalKey", title, scope, detail)), ${p(input.text.toLowerCase())}) > 0`);
    return {
      rows: await ctx.lake.query<z.infer<typeof FoundIncident>>(
        `SELECT "incidentKey" AS id, source, "externalKey" AS key, title, detail, url, scope, "sourceRepository" AS repository, "sourceState" AS state, status, issue, events,
                ${isoTime('"firstSeen"')} AS "firstSeen", ${isoTime('"lastSeen"')} AS "lastSeen"
         FROM "Incident" WHERE ${clauses.join(" AND ")} ORDER BY "lastSeen" DESC LIMIT ${p(input.limit)}`,
        ...params,
      ),
    };
  },
});

export const getThreadWork = read("getThreadWork", {
  kind: "read",
  description: "What the calling thread works on: the stage run or incident triage that began in it (the latest), or null for a thread that began none. Read it when a person writes into your thread after your run.",
  input: z.object({}),
  output: z.object({ work: z.object({ subject: z.enum(["issue", "incident"]), key: z.string(), stage: z.enum(stages), attempt: z.number().int(), status: z.enum(runStatuses), decision: z.string().nullable() }).nullable() }),
  reads: [StageRun, Incident],
  handler: async ({ ctx }) => {
    const thread = ctx.principal.attrs.thread;
    if (!thread) return { work: null };
    const [work] = await ctx.lake.query<{ subject: "issue" | "incident"; key: string; stage: (typeof stages)[number]; attempt: number; status: (typeof runStatuses)[number]; decision: string | null }>(
      `SELECT * FROM (
         SELECT 'issue' AS subject, issue AS key, stage, attempt, status, decision, "startedAt" AS at FROM "StageRun" WHERE thread = $1
         UNION ALL
         SELECT 'incident', "incidentKey", 'triage', coalesce(attempt, 0), coalesce("triageStatus", 'running'), status, "triagedAt" FROM "Incident" WHERE "triageThread" = $1
       ) work ORDER BY at DESC NULLS FIRST LIMIT 1`,
      thread,
    );
    return { work: work ? { subject: work.subject, key: work.key, stage: work.stage, attempt: Number(work.attempt), status: work.status, decision: work.decision } : null };
  },
});

export const listMonitoring = read("listMonitoring", {
  kind: "read",
  description: "The issues being monitored after their change merged: when it merged, until when it is watched, and whether the window has passed. The Monitor's sweep works through these.",
  input: z.object({}),
  output: z.object({ rows: z.array(Monitored) }),
  reads: [boardRows, pullGrid, Issue],
  handler: async ({ ctx }) => ({
    rows: await ctx.lake.query<z.infer<typeof Monitored>>(
      `SELECT b.id AS issue, b.key, b.title, b.repository, b.pull_request AS "pullRequest", ${isoTime("p.merged_at")} AS "mergedAt",
              ${isoTime('i."monitoringUntil"')} AS until, coalesce(i."monitoringUntil" <= now(), false) AS due
       FROM board_rows b JOIN "Issue" i ON i."issueKey" = b.id LEFT JOIN pull_grid p ON p.id = b.pull_request
       WHERE b.kind = 'issue' AND b.state = 'monitoring' ORDER BY i."monitoringUntil" NULLS FIRST`,
    ),
  }),
});

// ------------------------------------------------------------------ the factory and its settings

const Rule = z.object({ stage: z.enum(stages), autoStart: z.boolean(), who: z.enum(["anyone", "restricted"]), allowed: z.array(z.string()), triggerLabels: z.array(z.string()), changed: z.boolean() });
export const RepositorySettings = z.object({
  fullName: z.string(),
  defaultBranch: z.string(),
  project: z.string().nullable(),
  description: z.string().nullable(),
  install: z.array(z.string()),
  test: z.array(z.string()),
  lint: z.array(z.string()),
  devServerCommand: z.string().nullable(),
  devServerPort: z.number().int().nullable(),
  devServerReadyPath: z.string().nullable(),
  sentryProjects: z.array(z.string()),
  alarmPrefixes: z.array(z.string()),
});
const Mapping = z.object({ key: z.string(), tracker: z.enum(["github", "linear"]), kind: z.enum(["type", "severity", "priority", "state"]), value: z.string(), labels: z.array(z.string()), means: z.string().nullable(), changed: z.boolean() });

export const getFactorySpec = lakeSpec({
  description:
    "The factory and its settings: its name, issue prefix, from when work starts by itself, the Monitor's window, the Linear teams it takes, its repositories (with their commands, dev server, Sentry projects and alarm prefixes), each stage's start rule (auto-start, who may start it, trigger labels), how its trackers' labels, priorities and states read (`mappings`, by key), the identities seen at its trackers, and how many issues are in each state.",
  input: z.object({}),
  output: z.object({
    name: z.string(),
    issuePrefix: z.string(),
    autoStartFrom: ts.nullable(),
    monitoringWindowHours: z.number(),
    linearTeams: z.array(z.string()),
    repositories: z.array(RepositorySettings),
    rules: z.array(Rule),
    mappings: z.array(Mapping),
    identities: z.array(z.string()),
    counts: z.record(z.string(), z.number()),
  }),
  reads: [Factory, StageSettings, TrackerMapping, Repository, boardRows],
  handler: async ({ ctx }) => {
    const [[factory], repositories, rules, mappings, identities, counts] = await Promise.all([
      ctx.lake.query<{ name: string; issuePrefix: string; autoStartFrom: string | null; monitoringWindowHours: number; linearTeams: string[] | null }>(
        `SELECT name, "issuePrefix", ${isoTime('"autoStartFrom"')} AS "autoStartFrom", "monitoringWindowHours", to_jsonb("linearTeams") AS "linearTeams" FROM "Factory" LIMIT 1`,
      ),
      ctx.lake.query<z.infer<typeof RepositorySettings>>(
        `SELECT "fullName", "defaultBranch", project, description, to_jsonb(install) AS install, to_jsonb(test) AS test, to_jsonb(lint) AS lint,
                "devServerCommand", "devServerPort", "devServerReadyPath", to_jsonb("sentryProjects") AS "sentryProjects", to_jsonb("alarmPrefixes") AS "alarmPrefixes"
         FROM "Repository" ORDER BY "fullName"`,
      ),
      ctx.lake.query<z.infer<typeof Rule>>(
        `SELECT stage, coalesce("autoStart", "defaultAutoStart") AS "autoStart", coalesce(who, "defaultWho") AS who,
                to_jsonb(coalesce(allowed, "defaultAllowed")) AS allowed, to_jsonb(coalesce("triggerLabels", "defaultTriggerLabels")) AS "triggerLabels",
                ("updatedAt" IS NOT NULL) AS changed
         FROM "StageSettings"`,
      ),
      ctx.lake.query<z.infer<typeof Mapping>>(
        `SELECT "mappingKey" AS key, tracker, kind, value, to_jsonb(coalesce(labels, "defaultLabels")) AS labels, coalesce(means, "defaultMeans") AS means,
                (labels IS NOT NULL OR means IS NOT NULL) AS changed
         FROM "TrackerMapping" ORDER BY tracker, kind, value`,
      ),
      ctx.lake.query<{ reporter: string }>(`SELECT DISTINCT lower(reporter) AS reporter FROM board_rows WHERE kind = 'issue' AND reporter IS NOT NULL AND source <> 'tilde' ORDER BY 1 LIMIT 200`),
      ctx.lake.query<{ state: string; n: number }>(`SELECT state, count(*) AS n FROM board_rows GROUP BY 1`),
    ]);
    return {
      name: factory?.name ?? "Factory",
      issuePrefix: factory?.issuePrefix ?? "FAC",
      autoStartFrom: factory?.autoStartFrom ?? null,
      monitoringWindowHours: Number(factory?.monitoringWindowHours ?? 24),
      linearTeams: factory?.linearTeams ?? [],
      repositories: repositories.map((r) => ({ ...r, devServerPort: r.devServerPort === null ? null : Number(r.devServerPort) })),
      rules: stages.flatMap((stage) => rules.filter((r) => r.stage === stage)),
      mappings,
      identities: identities.map((i) => i.reporter),
      counts: Object.fromEntries(counts.map((c) => [c.state, Number(c.n)])),
    };
  },
});
export const getFactory = read("getFactory", { kind: "read", ...getFactorySpec });

// ------------------------------------------------------------------ threads and pull requests

export const ThreadRow = z.object({
  id: z.string(),
  title: z.string(),
  agent: z.string(),
  /** The registry agent the thread belongs to; with `id` it opens the chat. */
  agentId: z.string(),
  stage: z.enum(stages).nullable(),
  issue: z.string().nullable(),
  issueKey: z.string().nullable(),
  issueTitle: z.string().nullable(),
  severity: z.string().nullable(),
  repo: z.string(),
  status: z.enum(["running", "needs_you", "blocked", "queued", "done", "failed"]),
  activity: z.string(),
  pullRequest: z.string().nullable(),
  model: z.string(),
  tokens: z.number().int(),
  costUsd: z.number(),
  startedAt: ts,
  lastActivityAt: ts,
});
export const PullRow = z.object({
  id: z.string(),
  number: z.number().int(),
  title: z.string(),
  repo: z.string(),
  agent: z.string(),
  issue: z.string().nullable(),
  branch: z.string(),
  checks: z.enum(["passing", "failing", "pending"]),
  review: Verdict,
  findings: z.number().int(),
  additions: z.number().int(),
  deletions: z.number().int(),
  files: z.number().int(),
  openedAt: ts,
  updatedAt: ts,
  state: z.enum(["open", "merged", "closed"]),
});

const threadGridSpec = grid("thread_grid", "status", {
  id: "text", title: "text", agent: "enum", agent_id: "text", stage: "enum?", issue: "text?", issue_key: "text?", issue_title: "text?", severity: "enum?", repo: "text",
  status: "enum", activity: "text", pull_request: "text?", model: "enum", tokens: "number", cost_usd: "number", started_at: "time", last_activity_at: "time",
});
const pullGridSpec = grid("pull_grid", "state", {
  id: "text", number: "number", title: "text", repo: "text", agent: "enum", issue: "text?", branch: "text", checks: "enum", review: "enum",
  findings: "number", additions: "number", deletions: "number", files: "number", opened_at: "time", updated_at: "time", state: "enum",
});

export const listThreadsSpec = lakeSpec({
  description: "A page of the threads grid: the threads the factory's agents work in.",
  input: GridQuery,
  output: page(ThreadRow),
  reads: [threadGrid],
  handler: ({ input, ctx }) => gridPage<z.infer<typeof ThreadRow>>(ctx, threadGridSpec, input),
});
export const listThreads = read("listThreads", { kind: "read", ...listThreadsSpec });

export const listPullRequestsSpec = lakeSpec({
  description: "A page of the pull requests grid.",
  input: GridQuery,
  output: page(PullRow),
  reads: [pullGrid],
  handler: ({ input, ctx }) => gridPage<z.infer<typeof PullRow>>(ctx, pullGridSpec, input),
});
export const listPullRequests = read("listPullRequests", { kind: "read", ...listPullRequestsSpec });

const CheckRow = z.object({ name: z.string(), status: z.enum(["passing", "failing", "pending"]), url: z.string().nullable() });
const FindingRow = z.object({ id: z.string(), reviewId: z.string(), severity: z.enum(["blocking", "suggestion"]), path: z.string(), line: z.number().int(), text: z.string(), resolved: z.boolean() });
const ReviewRow = z.object({ id: z.string(), verdict: z.enum(["approved", "changes_requested"]), rating: z.number(), round: z.number().int(), model: z.string(), summary: z.string(), reviewedAt: ts });

export const getPullRequestSpec = lakeSpec({
  description: "A pull request with its checks, the Reviewer's rounds and findings, GitHub's own review decision and the threads that worked its issue.",
  input: z.object({ id: z.string() }),
  output: z
    .object({ pull: PullRow, url: z.string(), base: z.string(), author: z.string(), githubReview: Verdict, checks: z.array(CheckRow), reviews: z.array(ReviewRow), findings: z.array(FindingRow), threads: z.array(ThreadRow) })
    .nullable(),
  reads: [pullGrid, threadGrid, Check, Review, Finding],
  handler: async ({ input, ctx }) => {
    const [pull] = await ctx.lake.query<z.infer<typeof PullRow>>(`SELECT ${pullGridSpec.select} FROM pull_grid WHERE id = $1`, input.id);
    if (!pull) return null;
    const [facts] = await ctx.lake.query<{ url: string; base: string; author: string; githubReview: z.infer<typeof Verdict> }>(`SELECT url, base, author, github_review AS "githubReview" FROM pull_grid WHERE id = $1`, input.id);
    const [checks, reviews, findings, threads] = await Promise.all([
      ctx.lake.query<z.infer<typeof CheckRow>>(`SELECT name, status, url FROM "Check" WHERE "pullRequest" = $1 ORDER BY name`, input.id),
      ctx.lake.query<z.infer<typeof ReviewRow>>(`SELECT "reviewId" AS id, verdict, rating, round, model, summary, ${isoTime('"reviewedAt"')} AS "reviewedAt" FROM "Review" WHERE "pullRequest" = $1 ORDER BY round DESC`, input.id),
      ctx.lake.query<z.infer<typeof FindingRow>>(`SELECT "findingId" AS id, review AS "reviewId", severity, path, line, text, coalesce(resolved, false) AS resolved FROM "Finding" WHERE "pullRequest" = $1 ORDER BY severity, path, line`, input.id),
      ctx.lake.query<z.infer<typeof ThreadRow>>(`SELECT ${threadGridSpec.select} FROM thread_grid WHERE pull_request = $1 ORDER BY started_at`, input.id),
    ]);
    return { pull, ...facts, checks, reviews, findings, threads };
  },
});
export const getPullRequest = read("getPullRequest", { kind: "read", ...getPullRequestSpec });

export const lakeReads = [listBoard, getIssue, findIssues, findIncidents, getThreadWork, listMonitoring, getFactory, listThreads, listPullRequests, getPullRequest];
