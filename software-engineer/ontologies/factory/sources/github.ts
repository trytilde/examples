// GitHub: the git forge and an issue tracker in one connection. The App's webhook is routed by
// event into pull requests, reviews, check runs and issues. Nothing is backfilled: a pull request
// or issue opened before the factory was connected appears when it next changes. (`github.sync`
// backfills pull requests, reviews and check runs, but has no issues stream.)
import { github as githubPipelines, model, source, sql } from "@trytilde/ontology";
import { TrackerMapping } from "../factory.ts";
import { diffedTable, raw } from "../lib.ts";
import { connections } from "../connections.ts";
import { labelled, mappingsOf, typeLabel } from "./mappings.ts";
import { labelEventColumns, trackerIssueColumns } from "./shapes.ts";

export const github = source("github", {
  from: githubPipelines.webhook({
    connection: connections.github,
    route: { pull_request: "pull_requests", pull_request_review: "pull_request_reviews", check_run: "check_runs", issues: "issues" },
    fallback: "other",
  }),
  // Each delivery is the object's state then: the newest per object, by its own update time.
  streams: {
    pull_requests: {
      key: raw("(payload->'repository'->>'full_name') || '#' || (payload->'pull_request'->>'number')"),
      newest: raw("CAST((payload->'pull_request'->>'updated_at') AS TIMESTAMPTZ)"),
    },
    pull_request_reviews: {
      key: raw("CAST((payload->'review'->>'id') AS VARCHAR)"),
      newest: raw("CAST((payload->'review'->>'submitted_at') AS TIMESTAMPTZ)"),
    },
    check_runs: {
      key: raw("CAST((payload->'check_run'->>'id') AS VARCHAR)"),
      newest: raw("CAST(coalesce((payload->'check_run'->>'completed_at'), (payload->'check_run'->>'started_at')) AS TIMESTAMPTZ)"),
    },
    /** GitHub sends pull requests as issues too; those are not issues here. */
    issues: {
      key: raw("CASE WHEN (payload->'issue'->'pull_request') IS NULL THEN (payload->'repository'->>'full_name') || '#' || (payload->'issue'->>'number') END"),
      newest: raw("CAST((payload->'issue'->>'updated_at') AS TIMESTAMPTZ)"),
      deleted: raw("(payload->>'action') = 'deleted'"),
      history: true,
    },
    other: { current: false },
  },
});

export const githubPulls = github.pull_requests;
export const githubReviews = github.pull_request_reviews;
export const githubCheckRuns = github.check_runs;
export const githubIssuesLatest = github.issues;


export const githubIssues = diffedTable({
  name: "github_issue_rows",
  schema: "staging",
  key: "issue_key",
  description: "GitHub issues in the trackers' common shape.",
  columns: trackerIssueColumns,
  gate: ({ changes }) => sql`SELECT 1 FROM ${changes(githubIssuesLatest)} AS changed UNION ALL SELECT 1 FROM ${changes(TrackerMapping)} AS changed LIMIT 1`,
  body: ({ ref }) =>
    sql`WITH m AS (${mappingsOf(ref, "github")})
SELECT 'github:' || g.key AS issue_key, 'github' AS source, g.key AS external_key, (i->>'node_id') AS tracker_id,
       (i->>'title') AS title, (i->>'body') AS description, (i->>'html_url') AS url, g.repository,
       lower(i->'user'->>'login') AS reporter, (i->'user'->>'login') AS reporter_name, g.labels,
       ${labelled("type", "g.labels")} AS type, ${typeLabel("g.labels")} AS type_label, ${labelled("severity", "g.labels")} AS severity,
       CASE WHEN (i->>'state') <> 'closed' THEN 'intake' WHEN (i->>'state_reason') = 'not_planned' THEN 'cancelled' ELSE 'done' END AS source_state,
       CAST((i->>'created_at') AS TIMESTAMPTZ) AS created_at, CAST((i->>'updated_at') AS TIMESTAMPTZ) AS updated_at
FROM (SELECT _key AS key, (payload->'repository'->>'full_name') AS repository, (payload->'issue') AS i,
             ARRAY(SELECT lower(l->>'name') FROM jsonb_array_elements(coalesce(payload->'issue'->'labels', '[]'::jsonb)) AS l) AS labels
      FROM ${ref(githubIssuesLatest)}) g`,
});

/** Who added which label: every `labeled` delivery, kept for good (the issue itself only says which labels it has). */
export const githubLabelEvents = model({
  type: "model",
  name: "github_label_events",
  schema: "staging",
  materialization: "incremental",
  uniqueKey: "event_key",
  incrementalStrategy: "delete+insert",
  description: "GitHub `issues.labeled` deliveries: the label and who added it.",
  columns: labelEventColumns,
  sql: ({ src, changes, isIncremental }) => {
    const rows = (from: { sql: string }) =>
      sql`SELECT DISTINCT ON (event_key) * FROM (
    SELECT concat_ws('|', (payload->'repository'->>'full_name'), (payload->'issue'->>'number'), lower(payload->'label'->>'name'), (payload->'issue'->>'updated_at')) AS event_key,
           'github:' || (payload->'repository'->>'full_name') || '#' || (payload->'issue'->>'number') AS issue_key,
           lower(payload->'label'->>'name') AS label, lower(payload->'sender'->>'login') AS actor,
           CAST((payload->'issue'->>'updated_at') AS TIMESTAMPTZ) AS "at"
    FROM ${from} AS delivery
    WHERE (payload->>'action') = 'labeled' AND (payload->'issue'->'pull_request') IS NULL AND (payload->'label'->>'name') IS NOT NULL
) labeled ORDER BY event_key`;
    return isIncremental ? rows(changes(github.issues.history)) : rows(src(github.issues.history));
  },
});
