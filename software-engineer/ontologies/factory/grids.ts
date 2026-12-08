// The tables behind the spaces: one row per board card, thread and pull request exactly as shown,
// kept by ducktail as their upstreams change, so a read is a lookup and nothing is joined or
// classified per request. Each is built over the object tables (`ref(Issue)`: one row per key, a
// column per property id, what the sources say and what the factory's actions set). They are a
// ducktail run behind an action's commit.
import { type ModelIndex, sql } from "@trytilde/ontology";
import { Thread } from "./catalog.ts";
import { Repository } from "./factory.ts";
import { Incident } from "./incident.ts";
import { Issue, StageRun } from "./issue.ts";
import { diffedTable, raw, repoName, t } from "./lib.ts";
import { Check, Finding, PullRequest, Review } from "./pull-request.ts";
import { stageRequests } from "./requests.ts";

const search: ModelIndex = { columns: ["to_tsvector('simple', search)"], method: "gin" };

/** The role that works a stage, as people read it. */
const roleName = (stage: string) => `CASE ${stage} WHEN 'triage' THEN 'Triager' WHEN 'planning' THEN 'Planner' WHEN 'in_progress' THEN 'Engineer' WHEN 'review' THEN 'Reviewer' WHEN 'monitoring' THEN 'Monitor' END`;

/** The Reviewer's latest round per pull request, with its finding counts. */
const reviewContext = (reviews: string, findings: string) => `
latest_review AS (SELECT DISTINCT ON (pull_request) * FROM ${reviews} ORDER BY pull_request, round DESC),
review_counts AS (SELECT review, count(*) AS found, count(*) FILTER (WHERE severity = 'blocking' AND resolved IS NOT TRUE) AS blocking FROM ${findings} GROUP BY 1)`;

/** A pull request with its checks folded and the Reviewer's verdict over GitHub's. */
export const pullGrid = diffedTable({
  name: "pull_grid",
  schema: "grids",
  key: "id",
  description: "The pull requests grid's rows.",
  indexes: [{ columns: ["updated_at", "id"] }, { columns: ["state", "updated_at", "id"] }, { columns: ["repo"] }, search],
  columns: {
    id: t.string(),
    number: t.int(),
    title: t.string(),
    repo: t.string(),
    repository: t.string(),
    agent: t.string(),
    issue: t.string().optional(),
    branch: t.string(),
    checks: t.string(),
    review: t.string(),
    findings: t.int(),
    additions: t.int(),
    deletions: t.int(),
    files: t.int(),
    opened_at: t.timestamp(),
    updated_at: t.timestamp(),
    merged_at: t.timestamp().optional(),
    state: t.string(),
    draft: t.bool(),
    url: t.string(),
    base: t.string(),
    author: t.string(),
    github_review: t.string(),
    search: t.string(),
  },
  body: ({ ref }) =>
    sql`WITH checks AS (
    SELECT pull_request AS pr_key, CASE WHEN bool_or(status = 'failing') THEN 'failing' WHEN bool_or(status = 'pending') THEN 'pending' ELSE 'passing' END AS checks
    FROM ${ref(Check)} GROUP BY 1
),
by_issue AS (SELECT DISTINCT ON (pull_request) pull_request, issue_key FROM ${ref(Issue)} WHERE pull_request IS NOT NULL ORDER BY pull_request, issue_key),${raw(reviewContext(ref(Review).sql, ref(Finding).sql))}
SELECT pr.pr_key AS id, pr.number, pr.title, ${raw(repoName("pr.repository"))} AS repo, pr.repository,
       CASE WHEN bi.issue_key IS NOT NULL THEN 'Engineer' ELSE pr.author END AS agent, bi.issue_key AS issue, pr.branch, coalesce(c.checks, 'pending') AS checks,
       coalesce(lr.verdict, pr.github_review) AS review, coalesce(rc.found, 0)::integer AS findings,
       pr.additions, pr.deletions, pr.files, pr.opened_at, pr.updated_at, pr.merged_at, pr.state, pr.draft, pr.url, pr.base, pr.author, pr.github_review,
       lower(concat_ws(' ', pr.number::text, pr.title, ${raw(repoName("pr.repository"))}, pr.branch)) AS search
FROM ${ref(PullRequest)} pr
LEFT JOIN checks c ON c.pr_key = pr.pr_key
LEFT JOIN by_issue bi ON bi.pull_request = pr.pr_key
LEFT JOIN latest_review lr ON lr.pull_request = pr.pr_key
LEFT JOIN review_counts rc ON rc.review = lr.review_id`,
});

/**
 * The board: a row per issue, and per incident triage has not yet attached to one. An issue filed
 * for an incident shows that incident as its source (its key, link and event count) and itself as
 * the tracker issue. The run is the latest stage run's, as the agent reported it unless Tilde saw
 * its thread fail; an issue waiting for a stage nobody has asked to start needs a person.
 */
export const boardRows = diffedTable({
  name: "board_rows",
  schema: "grids",
  key: "id",
  description: "The board's rows: issues, and incidents not yet attached to one.",
  indexes: [{ columns: ["updated_at", "id"] }, { columns: ["state", "updated_at"] }, search],
  columns: {
    id: t.string(),
    kind: t.string(),
    key: t.string(),
    source: t.string(),
    title: t.string(),
    url: t.string().optional(),
    repo: t.string(),
    repository: t.string().optional(),
    project: t.string().optional(),
    state: t.string(),
    awaiting: t.string().optional(),
    type: t.string(),
    type_origin: t.string(),
    type_label: t.string().optional(),
    severity: t.string().optional(),
    labels: t.array(t.string()),
    reporter: t.string().optional(),
    channel: t.string().optional(),
    place: t.string().optional(),
    tracker_system: t.string().optional(),
    tracker_key: t.string().optional(),
    tracker_url: t.string().optional(),
    run: t.string(),
    agent: t.string().optional(),
    activity: t.string().optional(),
    thread_id: t.string().optional(),
    pull_request: t.string().optional(),
    events: t.int().optional(),
    created_at: t.timestamp(),
    updated_at: t.timestamp(),
    search: t.string(),
  },
  body: ({ ref }) =>
    sql`WITH last_run AS (SELECT DISTINCT ON (issue) * FROM ${ref(StageRun)} ORDER BY issue, attempt DESC, started_at DESC),
origin AS (SELECT DISTINCT ON (issue) * FROM ${ref(Incident)} WHERE status = 'attached' AND "primary" IS TRUE ORDER BY issue, first_seen),
i AS (
    SELECT i.*, CASE WHEN i.source_state IN ('done', 'cancelled') THEN i.source_state ELSE coalesce(i.state, i.source_state) END AS shown_state,
           coalesce(i.repository, i.source_repository) AS work_repository
    FROM ${ref(Issue)} i
)
SELECT i.issue_key AS id, 'issue' AS kind, coalesce(o.external_key, i.external_key) AS key, coalesce(o.source, i.source) AS source, i.title,
       coalesce(o.url, i.url) AS url, coalesce(${raw(repoName("i.work_repository"))}, '') AS repo, i.work_repository AS repository, rp.project,
       i.shown_state AS state, CASE WHEN i.shown_state NOT IN ('done', 'cancelled') THEN i.awaiting END AS awaiting,
       coalesce(i.type, i.source_type, CASE WHEN o.incident_key IS NOT NULL THEN 'incident' ELSE 'task' END) AS type,
       CASE WHEN i.type_set_by = 'person' THEN 'person' WHEN i.type IS NOT NULL THEN 'classifier' WHEN i.source_type IS NOT NULL OR o.incident_key IS NOT NULL THEN 'source' ELSE 'classifier' END AS type_origin,
       i.type_label, coalesce(i.severity, i.source_severity, o.severity) AS severity, i.labels,
       coalesce(i.reporter_name, i.reporter) AS reporter, i.channel, i.place,
       CASE WHEN i.source <> 'tilde' THEN i.source END AS tracker_system, CASE WHEN i.source <> 'tilde' THEN i.external_key END AS tracker_key,
       CASE WHEN i.source <> 'tilde' THEN i.url END AS tracker_url,
       CASE WHEN i.shown_state IN ('done', 'cancelled') THEN 'done'
            WHEN i.awaiting IS NOT NULL THEN CASE WHEN q.request_key IS NOT NULL THEN 'idle' ELSE 'needs_you' END
            WHEN r.run_id IS NULL THEN 'idle'
            WHEN r.status = 'running' AND th.derived_status = 'failed' THEN 'failed'
            ELSE r.status END AS run,
       ${raw(roleName("r.stage"))} AS agent, r.activity, r.thread AS thread_id, i.pull_request, o.events,
       i.created_at, greatest(i.updated_at, i.state_changed_at, r.started_at, r.ended_at, th.last_activity_at) AS updated_at,
       lower(concat_ws(' ', i.external_key, o.external_key, i.title, ${raw(repoName("i.work_repository"))}, rp.project, i.reporter_name, array_to_string(i.labels, ' '))) AS search
FROM i
LEFT JOIN origin o ON o.issue = i.issue_key
LEFT JOIN last_run r ON r.issue = i.issue_key
LEFT JOIN ${ref(Thread)} th ON th.thread_id = r.thread
LEFT JOIN ${ref(Repository)} rp ON rp.full_name = i.work_repository
LEFT JOIN ${ref(stageRequests)} q ON q.subject = 'issue' AND q.key = i.issue_key
UNION ALL
SELECT n.incident_key, 'incident', n.external_key, n.source, n.title, n.url, coalesce(${raw(repoName("n.source_repository"))}, ''), n.source_repository, rp.project,
       CASE n.status WHEN 'triaging' THEN 'triage' WHEN 'dismissed' THEN 'cancelled' ELSE 'intake' END, NULL,
       'incident', 'source', NULL, n.severity, ARRAY[]::text[], NULL, NULL, NULL, NULL, NULL, NULL,
       CASE WHEN n.status = 'dismissed' THEN 'done' WHEN n.status IS NULL THEN 'idle'
            WHEN n.triage_status = 'running' AND th.derived_status = 'failed' THEN 'failed' ELSE coalesce(n.triage_status, 'idle') END,
       CASE WHEN n.triage_thread IS NOT NULL THEN 'Triager' END, n.triage_activity, n.triage_thread, NULL, n.events,
       n.first_seen, greatest(n.last_seen, n.triaged_at, th.last_activity_at),
       lower(concat_ws(' ', n.external_key, n.title, n.scope, ${raw(repoName("n.source_repository"))}))
FROM ${ref(Incident)} n
LEFT JOIN ${ref(Thread)} th ON th.thread_id = n.triage_thread
LEFT JOIN ${ref(Repository)} rp ON rp.full_name = n.source_repository
WHERE n.status IS DISTINCT FROM 'attached'`,
});

/**
 * The threads the factory's agents work in: each stage run's thread and each incident triage's,
 * with the issue it works, its status and what it cost. A thread no run names (a chat with Ash)
 * is listed by its registry agent.
 */
export const threadGrid = diffedTable({
  name: "thread_grid",
  schema: "grids",
  key: "id",
  description: "The threads grid's rows.",
  indexes: [{ columns: ["last_activity_at", "id"] }, { columns: ["status", "last_activity_at", "id"] }, { columns: ["issue"] }, search],
  columns: {
    id: t.string(),
    title: t.string(),
    agent: t.string(),
    agent_id: t.string(),
    stage: t.string().optional(),
    issue: t.string().optional(),
    issue_key: t.string().optional(),
    issue_title: t.string().optional(),
    severity: t.string().optional(),
    repo: t.string(),
    status: t.string(),
    activity: t.string(),
    pull_request: t.string().optional(),
    model: t.string(),
    tokens: t.int(),
    cost_usd: t.float(),
    started_at: t.timestamp(),
    last_activity_at: t.timestamp(),
    search: t.string(),
  },
  body: ({ ref }) =>
    sql`WITH work AS (
    SELECT DISTINCT ON (thread) * FROM (
        SELECT r.thread, r.stage, r.issue AS subject, r.status, r.activity, r.started_at FROM ${ref(StageRun)} r
        UNION ALL
        SELECT n.triage_thread, 'triage', n.incident_key, coalesce(n.triage_status, 'running'), n.triage_activity, n.triaged_at FROM ${ref(Incident)} n WHERE n.triage_thread IS NOT NULL
    ) runs ORDER BY thread, started_at DESC NULLS LAST
)
SELECT th.thread_id AS id, th.title, coalesce(${raw(roleName("w.stage"))}, 'Ash') AS agent, th.agent_id, w.stage,
       b.id AS issue, b.key AS issue_key, b.title AS issue_title, b.severity, coalesce(b.repo, '') AS repo,
       CASE WHEN w.thread IS NULL THEN th.derived_status
            WHEN w.status = 'running' AND th.derived_status IN ('failed', 'done') THEN th.derived_status
            ELSE w.status END AS status,
       coalesce(w.activity, th.objective, '') AS activity, b.pull_request, coalesce(th.model, '') AS model, th.tokens, th.cost_micros / 1e6 AS cost_usd,
       coalesce(th.started_at, th.last_activity_at, w.started_at, TIMESTAMPTZ 'epoch') AS started_at,
       coalesce(th.last_activity_at, th.started_at, w.started_at, TIMESTAMPTZ 'epoch') AS last_activity_at,
       lower(concat_ws(' ', th.thread_id, th.title, ${raw(roleName("w.stage"))}, b.key, b.title, b.repo, w.activity)) AS search
FROM ${ref(Thread)} th
LEFT JOIN work w ON w.thread = th.thread_id
LEFT JOIN ${ref(boardRows)} b ON b.id = w.subject`,
});

export const gridModels = [pullGrid, boardRows, threadGrid];
