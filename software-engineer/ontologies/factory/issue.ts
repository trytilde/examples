// The Issue transactional view: one instance per issue (`issue:<source>:<key>`), whichever
// tracker it came from (sources/index.ts `trackers`) or made in Tilde (factory.ts NativeIssue).
// The tracker owns what the issue says; the factory owns where it stands in the lifecycle
// (lifecycle.ts), what its agents concluded and what they attached:
//
// - `state`, and `awaiting`: the stage whose agent the issue waits for. A card moves when the next
//   agent picks it up (`beginStage`), so a finished stage's result only names what comes next;
//   requests.ts turns that, with the stage's start rule, into the signal that starts the agent.
// - StageRun: one run of a stage's agent on the issue, in its own Tilde thread (the board opens
//   it as a chat). The agent begins it, reports progress on it and ends it with its stage's
//   submit action, which is the only way an agent moves an issue.
// - Reference: what agents found while working it: code, wiki pages, pull requests, other issues.
//
// Actions set values and take no idempotency keys; repeating one is harmless.
import { z } from "zod";
import { action, object, sql, type Sql, transactionalView } from "@trytilde/ontology";
import { NativeIssue } from "./factory.ts";
import { awaitedStage, effectiveState, issueTypes, type Outcome, type RunStatus, runStatuses, severities, type Stage, stageOf, stages, states, transition } from "./lifecycle.ts";
import { raw, recomputedCellTable, t } from "./lib.ts";
import { trackers } from "./sources/index.ts";
import { trackerIssueColumns, trackerIssueNames } from "./sources/shapes.ts";

/** A Tilde-made issue keeps the key it was made with (`FAC-12`), whatever the prefix is now. */
const nativeKey = "n.key";

export const issueRows = recomputedCellTable({
  name: "issue_rows",
  key: "issue_key",
  description: "Every tracker's issues and the issues made in Tilde, as one table.",
  columns: { ...trackerIssueColumns, channel: t.string().optional(), place: t.string().optional(), native_id: t.string().optional() },
  rows: ({ ref, filter }) => {
    const tracked = trackers.map((tracker) => sql`SELECT ${raw(trackerIssueNames)}, NULL::text AS channel, NULL::text AS place, NULL::text AS native_id FROM ${ref(tracker.issues)} WHERE ${filter("issue_key")}`);
    const native = sql`SELECT 'tilde:' || ${raw(nativeKey)} AS issue_key, 'tilde' AS source, ${raw(nativeKey)} AS external_key, n.native_id AS tracker_id,
       n.title, n.description, NULL::text AS url, n.repository, NULL::text AS reporter, n.reporter_name, ARRAY[]::text[] AS labels,
       n.type, NULL::text AS type_label, n.severity, 'intake' AS source_state, n.created_at, n.created_at AS updated_at,
       n.channel, n.place, n.native_id
FROM ${ref(NativeIssue)} n WHERE ${filter(`'tilde:' || ${nativeKey}`)}`;
    return [...tracked, native].reduce((all: Sql, part: Sql) => sql`${all}
UNION ALL
${part}`);
  },
  touched: ({ changes }) =>
    [...trackers.map((tracker) => sql`SELECT issue_key AS k FROM ${changes(tracker.issues)} AS changed`), sql`SELECT 'tilde:' || ${raw(nativeKey)} FROM ${changes(NativeIssue)} AS n`].reduce(
      (all: Sql, part: Sql) => sql`${all}
UNION ${part}`,
    ),
});

export const Issue = object("Issue", {
  id: "issue",
  description: "A piece of work for the factory: a tracker's issue or one made in Tilde, with where it stands in the lifecycle.",
  key: "issueKey",
  source: issueRows,
  history: true,
  properties: {
    issueKey: t.string().map(sql`issue_key`),
    source: t.enum("github", "linear", "tilde").map(sql`source`),
    externalKey: t.string().map(sql`external_key`).describe("The tracker's key (ENG-412, owner/repo#88) or the factory's own (FAC-12)"),
    trackerId: t.string().optional().map(sql`tracker_id`),
    title: t.string().map(sql`title`),
    description: t.string().optional().map(sql`description`),
    url: t.string().optional().map(sql`url`),
    sourceRepository: t.string().optional().map(sql`repository`),
    reporter: t.string().optional().map(sql`reporter`),
    reporterName: t.string().optional().map(sql`reporter_name`),
    labels: t.array(t.string()).map(sql`labels`),
    sourceType: t.enum(...issueTypes).optional().map(sql`type`),
    typeLabel: t.string().optional().map(sql`type_label`),
    sourceSeverity: t.enum(...severities).optional().map(sql`severity`),
    sourceState: t.enum(...states).map(sql`source_state`),
    createdAt: t.timestamp().map(sql`created_at`),
    updatedAt: t.timestamp().map(sql`updated_at`),
    channel: t.enum("board", "app", "slack").optional().map(sql`channel`),
    place: t.string().optional().map(sql`place`),
    nativeIssue: t.ref("NativeIssue").optional().map(sql`native_id`),
    // The lifecycle, owned here.
    state: t.enum(...states).optional().owned(),
    awaiting: t.enum(...stages).optional().owned().describe("The stage whose agent the issue waits for"),
    attempt: t.int().optional().owned().describe("Counts the times a stage was asked for; with the stage, a run's identity"),
    startRequestedAttempt: t.int().optional().owned().describe("The attempt a person asked to start, whatever the stage's rule says"),
    stateReason: t.string().optional().owned().describe("Why it last moved: an agent's reason for sending it back, a person's note"),
    stateChangedBy: t.string().optional().owned(),
    stateChangedAt: t.timestamp().optional().owned(),
    // What triage and the later stages concluded.
    type: t.enum(...issueTypes).optional().owned(),
    typeSetBy: t.enum("agent", "person").optional().owned(),
    severity: t.enum(...severities).optional().owned(),
    repository: t.string().optional().owned().describe("`owner/name`: where the work happens"),
    duplicateOf: t.ref("Issue").optional().owned(),
    plan: t.string().optional().owned().describe("The Planner's plan, in Markdown"),
    pullRequest: t.ref("PullRequest").optional().owned(),
    monitoringUntil: t.timestamp().optional().owned(),
  },
});

/** Ontology-owned: one run of a stage's agent on an issue. */
export const StageRun = object("StageRun", {
  id: "stage_run",
  description: "A run of a stage's agent on an issue, in its own Tilde thread.",
  key: "runId",
  properties: {
    runId: t.string(),
    issue: t.ref("Issue"),
    stage: t.enum(...stages),
    attempt: t.int(),
    thread: t.string().describe("The Tilde thread the agent works in"),
    agent: t.string().describe("The agent's principal (`agent:<id>`)"),
    status: t.enum(...runStatuses),
    activity: t.string().optional().describe("What it is doing, in a line"),
    decision: t.string().optional(),
    summary: t.string().optional().describe("What it concluded, in Markdown"),
    startedAt: t.timestamp(),
    endedAt: t.timestamp().optional(),
  },
});

/** Ontology-owned: something an agent (or a person) attached to an issue. */
export const Reference = object("Reference", {
  id: "reference",
  description: "A code location, wiki page, pull request or other issue attached to an issue.",
  key: "referenceId",
  properties: {
    referenceId: t.string(),
    issue: t.ref("Issue"),
    kind: t.enum("code", "wiki", "pull_request", "issue"),
    /** Code: `owner/name`. Wiki: the folder (a repository's, or `shared`). Pull request: `owner/name#n`. Issue: its key. */
    target: t.string(),
    /** Code: the file's path. Wiki: the page's path. Otherwise the title. */
    title: t.string(),
    line: t.int().optional(),
    url: t.string(),
    relation: t.enum("introduced", "related", "duplicate", "blocks").optional(),
    addedBy: t.string(),
    addedAt: t.timestamp(),
  },
});

export const IssueView = transactionalView("Issue", { key: "issue_key", tables: { issues: issueRows }, dependsOn: { objects: [Issue, StageRun, Reference] } });

// ------------------------------------------------------------------ shared by the actions

type IssueRow = typeof Issue.$row;
type Ctx = { principal: { sub: string; act: readonly string[]; attrs: Readonly<Record<string, string>> }; require(condition: unknown, message: string): void; fail(message: string): never };

const caller = (ctx: Ctx) => ctx.principal.act[0] ?? ctx.principal.sub;
const now = () => new Date().toISOString();
const stateOf = (issue: IssueRow) => effectiveState({ state: issue.state, sourceState: issue.sourceState });
const PullRequestKey = z.string().regex(/^[\w.-]+\/[\w.-]+#\d+$/);
const Repository = z.string().regex(/^[\w.-]+\/[\w.-]+$/);
const lifecycleEdits = [Issue.state, Issue.awaiting, Issue.attempt, Issue.startRequestedAttempt, Issue.stateReason, Issue.stateChangedBy, Issue.stateChangedAt];

const ReferenceInput = z.object({
  kind: z.enum(["code", "wiki", "pull_request", "issue"]),
  target: z.string().min(1).max(300),
  title: z.string().min(1).max(500),
  line: z.number().int().min(1).optional(),
  url: z.url(),
  relation: z.enum(["introduced", "related", "duplicate", "blocks"]).optional(),
});

const Brief = z.object({
  issue: z.string(),
  key: z.string(),
  source: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  url: z.string().nullable(),
  state: z.enum(states),
  type: z.enum(issueTypes).nullable(),
  severity: z.enum(severities).nullable(),
  repository: z.string().nullable(),
  labels: z.array(z.string()),
  reporter: z.string().nullable(),
  plan: z.string().nullable(),
  pullRequest: z.string().nullable(),
  /** Why the issue came (back) to this stage, when a person or an agent said. */
  reason: z.string().nullable(),
  run: z.string(),
  attempt: z.number().int(),
});

const brief = (issue: IssueRow, run: string, attempt: number): z.infer<typeof Brief> => ({
  issue: issue.issueKey,
  key: issue.externalKey,
  source: issue.source,
  title: issue.title,
  description: issue.description,
  url: issue.url,
  state: stateOf(issue),
  type: issue.type ?? issue.sourceType,
  severity: issue.severity ?? issue.sourceSeverity,
  repository: issue.repository ?? issue.sourceRepository,
  labels: issue.labels,
  reporter: issue.reporterName ?? issue.reporter,
  plan: issue.plan,
  pullRequest: issue.pullRequest,
  reason: issue.stateReason,
  run,
  attempt,
});

/** The values that make an issue wait for a stage: a new attempt, counted from the last. */
const await_ = (issue: IssueRow, stage: Stage, by: string, reason: string | null) => ({
  awaiting: stage,
  attempt: (issue.attempt ?? 0) + 1,
  stateReason: reason,
  stateChangedBy: by,
  stateChangedAt: now(),
});

// ------------------------------------------------------------------ an agent's run

export const beginStage = action("beginStage", {
  description:
    "Begin a stage's run on the issue, as the agent a stage request started: records your thread as the run, moves the issue into the stage and answers the issue's brief. Refused when the request is stale (the issue moved on, or the run already began): end your run then.",
  view: IssueView,
  kind: "txWrite",
  input: z.object({ stage: z.enum(stages), attempt: z.number().int().min(0) }),
  output: Brief,
  reads: [Issue, StageRun],
  edits: [...lifecycleEdits, StageRun],
  handler: ({ input, view, ctx }) => {
    const issue = view.get(Issue, view.key)!;
    const thread = ctx.principal.attrs.thread;
    if (!thread) return ctx.fail("beginStage is called from an agent's thread");
    const existing = view.all(StageRun).find((r) => r.stage === input.stage && r.attempt === input.attempt);
    if (existing) {
      ctx.require(existing.thread === thread, `the ${input.stage} run of attempt ${input.attempt} already began in another thread`);
      return brief(issue, existing.runId, existing.attempt);
    }
    const state = stateOf(issue);
    // A merged pull request is what makes an issue in Review wait for monitoring: requests.ts saw it, this view cannot.
    const awaited = awaitedStage({ state, awaiting: issue.awaiting, pullRequestState: input.stage === "monitoring" && issue.pullRequest ? "merged" : null });
    ctx.require(awaited === input.stage, `the issue is not waiting for ${input.stage}`);
    ctx.require((issue.attempt ?? 0) === input.attempt, `attempt ${input.attempt} is not the issue's current one`);
    const run = ctx.create(StageRun, { issue: view.key, stage: input.stage, attempt: input.attempt, thread, agent: caller(ctx), status: "running", startedAt: now() });
    ctx.update(Issue, view.key, { state: input.stage, awaiting: null, stateChangedBy: caller(ctx), stateChangedAt: now() });
    return brief({ ...issue, state: input.stage }, run, input.attempt);
  },
});

/**
 * The run the caller works: the one that began in its thread. Monitoring is the exception: the
 * Monitor's sweep, a thread of its own, ends the watch another of its threads began, so there the
 * run is the agent's, whichever thread asks.
 */
function ownRun(view: { all(o: typeof StageRun): (typeof StageRun.$row)[] }, ctx: Ctx, stage?: Stage) {
  const thread = ctx.principal.attrs.thread;
  const mine = (r: typeof StageRun.$row) => r.thread === thread || (stage === "monitoring" && r.agent === caller(ctx));
  const run = view.all(StageRun).filter((r) => mine(r) && (!stage || r.stage === stage)).sort((a, b) => b.attempt - a.attempt)[0];
  if (!run) return ctx.fail(stage ? `you have no ${stage} run on the issue; only the agent that began the stage ends it` : "this thread has no run on the issue");
  return run;
}

export const reportProgress = action("reportProgress", {
  description: "Say what your run is doing on the issue, in a line the board shows; `needs_you` when you wait for a person's answer, `blocked` when you cannot go on.",
  view: IssueView,
  kind: "txWrite",
  input: z.object({ activity: z.string().min(1).max(200), status: z.enum(["running", "needs_you", "blocked"]).default("running") }),
  output: z.null(),
  reads: [StageRun],
  edits: [StageRun.activity, StageRun.status],
  handler: ({ input, view, ctx }) => {
    const run = ownRun(view, ctx);
    ctx.require(run.status !== "done", "the run has ended");
    ctx.update(StageRun, run.runId, { activity: input.activity, status: input.status });
    return null;
  },
});

type Tx = Ctx & {
  update(o: typeof Issue, key: string, values: Partial<IssueRow>): void;
  update(o: typeof StageRun, key: string, values: Partial<typeof StageRun.$row>): void;
};

/**
 * End the caller's run of `outcome.stage` with its result: the run takes the decision and the
 * summary, and the issue waits for the next stage, ends, or stays with this run. A run that
 * already ended may submit again while the issue has not moved past what it decided, so a
 * person's reply in the thread can change the result.
 */
function finish(
  view: { key: string; get(o: typeof Issue, key: string): IssueRow | null; all(o: typeof StageRun): (typeof StageRun.$row)[] },
  ctx: Tx,
  outcome: Outcome,
  result: { summary: string; reason?: string; values?: Partial<IssueRow> },
): { next: string | null } {
  const issue = view.get(Issue, view.key)!;
  const run = ownRun(view, ctx, outcome.stage);
  ctx.require(run.attempt === view.all(StageRun).filter((r) => r.stage === outcome.stage).reduce((max, r) => Math.max(max, r.attempt), 0), "a later run of this stage has replaced yours");
  ctx.require(stateOf(issue) === outcome.stage, `the issue has left ${outcome.stage}`);
  const { next, run: status } = transition(outcome as Outcome);
  const back = next !== null && next !== "done" && next !== "cancelled" && stages.indexOf(next) < stages.indexOf(outcome.stage);
  ctx.require(!back || result.reason, "say why the issue goes back (`reason`)");
  const ended: RunStatus = status;
  ctx.update(StageRun, run.runId, { status: ended, decision: outcome.decision, summary: result.summary, activity: null, endedAt: ended === "done" ? now() : null });
  const by = caller(ctx);
  const moved =
    next === null
      ? { awaiting: null }
      : next === "done" || next === "cancelled"
        ? { state: next, awaiting: null, stateReason: result.reason ?? null, stateChangedBy: by, stateChangedAt: now() }
        : // Counted from the run's own attempt, so submitting again asks for the same next attempt.
          { ...await_({ ...issue, attempt: run.attempt }, next, by, result.reason ?? null) };
  ctx.update(Issue, view.key, { ...result.values, ...moved });
  return { next };
}

const Submitted = z.object({ next: z.string().nullable().describe("The stage the issue now waits for, `done`, `cancelled`, or null when it stays with you") });
const Summary = z.string().min(20).max(20_000);
const Reason = z.string().min(5).max(2000).optional();
const submitEdits = [...lifecycleEdits, StageRun.status, StageRun.decision, StageRun.summary, StageRun.activity, StageRun.endedAt];

export const submitTriage = action("submitTriage", {
  description:
    "End triage with its result. `accept`: the issue is real and described well enough to plan; give its `type`, `repository` and, for a bug, `severity`. `needs_info`: you asked the reporter something and wait. `duplicate`: give `duplicateOf`. `cancel`: not work for the factory (noise, a question you answered); say why in `reason`. `summary` is what you found, in Markdown.",
  view: IssueView,
  kind: "txWrite",
  input: z.object({
    decision: z.enum(["accept", "needs_info", "duplicate", "cancel"]),
    type: z.enum(issueTypes),
    severity: z.enum(severities).optional(),
    repository: Repository.optional(),
    duplicateOf: z.string().optional(),
    summary: Summary,
    reason: Reason,
  }),
  output: Submitted,
  reads: [Issue, StageRun],
  edits: [...submitEdits, Issue.type, Issue.typeSetBy, Issue.severity, Issue.repository, Issue.duplicateOf],
  handler: ({ input, view, ctx }) => {
    const issue = view.get(Issue, view.key)!;
    ctx.require(input.decision !== "accept" || input.repository || issue.repository || issue.sourceRepository, "an accepted issue names its repository");
    ctx.require(input.decision !== "duplicate" || (input.duplicateOf && input.duplicateOf !== view.key), "a duplicate names the issue it duplicates (`duplicateOf`)");
    ctx.require(input.decision !== "cancel" || input.reason, "say why the issue is cancelled (`reason`)");
    return finish(view, ctx, { stage: "triage", decision: input.decision }, {
      summary: input.summary,
      reason: input.reason ?? (input.decision === "duplicate" ? `Duplicate of ${input.duplicateOf}` : undefined),
      values: {
        // A person's correction of the type stands.
        ...(issue.typeSetBy === "person" ? {} : { type: input.type, typeSetBy: "agent" as const }),
        ...(input.severity ? { severity: input.severity } : {}),
        ...(input.repository ? { repository: input.repository } : {}),
        ...(input.decision === "duplicate" ? { duplicateOf: input.duplicateOf } : {}),
      },
    });
  },
});

export const submitPlan = action("submitPlan", {
  description:
    "End planning with its result. `plan`: the plan is ready, in Markdown (`plan`): what changes where, how it is verified, what is out of scope. `needs_info`: you asked something and wait. `send_back`: the issue is not ready to plan; `reason` says what triage must settle.",
  view: IssueView,
  kind: "txWrite",
  input: z.object({ decision: z.enum(["plan", "needs_info", "send_back"]), plan: z.string().min(50).max(40_000).optional(), summary: Summary, reason: Reason }),
  output: Submitted,
  reads: [Issue, StageRun],
  edits: [...submitEdits, Issue.plan],
  handler: ({ input, view, ctx }) => {
    ctx.require(input.decision !== "plan" || input.plan, "a plan result carries the plan");
    return finish(view, ctx, { stage: "planning", decision: input.decision }, { summary: input.summary, reason: input.reason, values: input.plan ? { plan: input.plan } : {} });
  },
});

export const submitWork = action("submitWork", {
  description:
    "End the build with its result. `pull_request`: the change is pushed and its pull request open (`pullRequest`, `owner/repo#number`). `blocked`: you cannot finish and say what you need in `reason`. `send_back`: the plan cannot be built as written; `reason` says what planning must change.",
  view: IssueView,
  kind: "txWrite",
  input: z.object({ decision: z.enum(["pull_request", "blocked", "send_back"]), pullRequest: PullRequestKey.optional(), summary: Summary, reason: Reason }),
  output: Submitted,
  reads: [Issue, StageRun],
  edits: [...submitEdits, Issue.pullRequest],
  handler: ({ input, view, ctx }) => {
    ctx.require(input.decision !== "pull_request" || input.pullRequest, "a pull request result names the pull request");
    ctx.require(input.decision !== "blocked" || input.reason, "say what blocks you (`reason`)");
    return finish(view, ctx, { stage: "in_progress", decision: input.decision }, { summary: input.summary, reason: input.reason, values: input.pullRequest ? { pullRequest: input.pullRequest } : {} });
  },
});

export const submitReview = action("submitReview", {
  description:
    "End the review with its result, after recording the review on the pull request (recordReview). `approve`: ready to merge; the issue waits in Review for a person to merge it. `request_changes`: `reason` says what the Engineer must change.",
  view: IssueView,
  kind: "txWrite",
  input: z.object({ decision: z.enum(["approve", "request_changes"]), summary: Summary, reason: Reason }),
  output: Submitted,
  reads: [Issue, StageRun],
  edits: submitEdits,
  handler: ({ input, view, ctx }) => finish(view, ctx, { stage: "review", decision: input.decision }, { summary: input.summary, reason: input.reason }),
});

export const submitMonitoring = action("submitMonitoring", {
  description:
    "End monitoring with its result. `healthy`: the window passed (or the change cannot regress anything observable) and the issue is done. `regressed`: an incident recurred or a new one points at the change; `reason` names the evidence and the issue goes back to the Engineer.",
  view: IssueView,
  kind: "txWrite",
  input: z.object({ decision: z.enum(["healthy", "regressed"]), summary: Summary, reason: Reason }),
  output: Submitted,
  reads: [Issue, StageRun],
  edits: submitEdits,
  handler: ({ input, view, ctx }) => finish(view, ctx, { stage: "monitoring", decision: input.decision }, { summary: input.summary, reason: input.reason }),
});

export const watchUntil = action("watchUntil", {
  description: "Monitoring: record until when you watch the merged change (the end of the factory's monitoring window, from the merge).",
  view: IssueView,
  kind: "txWrite",
  input: z.object({ until: z.iso.datetime() }),
  output: z.null(),
  reads: [StageRun],
  edits: [Issue.monitoringUntil],
  handler: ({ input, view, ctx }) => {
    ownRun(view, ctx, "monitoring");
    ctx.update(Issue, view.key, { monitoringUntil: input.until });
    return null;
  },
});

// ------------------------------------------------------------------ references

export const addReference = action("addReference", {
  description:
    "Attach what you found to the issue. `code`: `target` the repository (`owner/name`), `title` the file's path, `line`, `url` a permalink. `wiki`: `target` the folder, `title` the page's path. `pull_request`: `target` `owner/name#n`, `title` its title, `relation` `introduced` for the change that caused a bug. `issue`: `target` the other issue's key, `relation` how it relates. The same `url` twice is one reference.",
  view: IssueView,
  kind: "txWrite",
  input: ReferenceInput,
  output: z.object({ reference: z.string() }),
  reads: [Reference],
  edits: [Reference],
  handler: ({ input, view, ctx }) => {
    const same = view.all(Reference).find((r) => r.kind === input.kind && r.url === input.url);
    if (same) return { reference: same.referenceId };
    return { reference: ctx.create(Reference, { ...input, issue: view.key, addedBy: caller(ctx), addedAt: now() }) };
  },
});

export const removeReference = action("removeReference", {
  description: "Remove a reference from the issue.",
  view: IssueView,
  kind: "txWrite",
  input: z.object({ reference: z.string() }),
  output: z.null(),
  reads: [Reference],
  edits: [Reference],
  handler: ({ input, view, ctx }) => {
    ctx.require(view.get(Reference, input.reference), "no such reference on this issue");
    ctx.delete(Reference, input.reference);
    return null;
  },
});

// ------------------------------------------------------------------ people

export const startStage = action("startStage", {
  description: "Start a stage's agent on the issue now, whatever the stage's start rule says: the stage it waits for, or again the stage it is in (a run that failed, or a new try). `stage` names another.",
  view: IssueView,
  kind: "txWrite",
  input: z.object({ stage: z.enum(stages).optional(), note: z.string().max(2000).optional() }),
  output: z.object({ stage: z.enum(stages), attempt: z.number().int() }),
  reads: [Issue, StageRun],
  edits: lifecycleEdits,
  handler: ({ input, view, ctx }) => {
    const issue = view.get(Issue, view.key)!;
    const state = stateOf(issue);
    const stage = input.stage ?? issue.awaiting ?? stageOf(state);
    if (!stage) return ctx.fail(`a ${state} issue has no stage to start; move it first`);
    const begun = view.all(StageRun).some((r) => r.stage === stage && r.attempt === (issue.attempt ?? 0));
    // An issue already waiting for this stage keeps its attempt: Start only lifts the rule.
    const waiting = !begun && awaitedStage({ state, awaiting: issue.awaiting }) === stage;
    const next = waiting ? { attempt: issue.attempt ?? 0 } : await_(issue, stage, caller(ctx), input.note ?? null);
    ctx.update(Issue, view.key, { ...next, startRequestedAttempt: next.attempt, ...(input.note && waiting ? { stateReason: input.note } : {}) });
    return { stage, attempt: next.attempt };
  },
});

export const moveIssue = action("moveIssue", {
  description: "Move the issue to a state by hand, with a note agents then read. Into a stage, the issue waits for that stage's agent as its start rule says; Done and Cancelled end it.",
  view: IssueView,
  kind: "txWrite",
  input: z.object({ state: z.enum(states), note: z.string().max(2000).optional() }),
  output: z.null(),
  reads: [Issue],
  edits: lifecycleEdits,
  handler: ({ input, view, ctx }) => {
    const issue = view.get(Issue, view.key)!;
    ctx.require(stateOf(issue) !== input.state || issue.awaiting, `the issue is already in ${input.state}`);
    const by = caller(ctx);
    const stage = input.state === "intake" ? null : stageOf(input.state);
    ctx.update(Issue, view.key, {
      state: input.state,
      ...(stage ? await_(issue, stage, by, input.note ?? null) : { awaiting: null, attempt: (issue.attempt ?? 0) + 1, stateReason: input.note ?? null, stateChangedBy: by, stateChangedAt: now() }),
    });
    return null;
  },
});

export const classifyIssue = action("classifyIssue", {
  description: "Correct the issue's type, severity or repository. A person's type stands over what triage says later.",
  view: IssueView,
  kind: "txWrite",
  input: z.object({ type: z.enum(issueTypes).optional(), severity: z.enum(severities).nullable().optional(), repository: Repository.optional() }),
  output: z.null(),
  reads: [Issue],
  edits: [Issue.type, Issue.typeSetBy, Issue.severity, Issue.repository],
  handler: ({ input, view, ctx }) => {
    ctx.update(Issue, view.key, {
      ...(input.type ? { type: input.type, typeSetBy: ctx.principal.sub.startsWith("agent:") ? ("agent" as const) : ("person" as const) } : {}),
      ...(input.severity !== undefined ? { severity: input.severity } : {}),
      ...(input.repository ? { repository: input.repository } : {}),
    });
    return null;
  },
});

export const linkPullRequest = action("linkPullRequest", {
  description: "Record the pull request that carries the issue's change (`owner/repo#number`), when it was opened outside a build run.",
  view: IssueView,
  kind: "txWrite",
  input: z.object({ pullRequest: PullRequestKey }),
  output: z.null(),
  reads: [Issue],
  edits: [Issue.pullRequest],
  handler: ({ input, view, ctx }) => {
    ctx.update(Issue, view.key, { pullRequest: input.pullRequest });
    return null;
  },
});

export const runActions = [beginStage, reportProgress, submitTriage, submitPlan, submitWork, submitReview, submitMonitoring, watchUntil];
export const referenceActions = [addReference, removeReference];
export const peopleActions = [startStage, moveIssue, classifyIssue, linkPullRequest];
export const issueActions = [...runActions, ...referenceActions, ...peopleActions];
