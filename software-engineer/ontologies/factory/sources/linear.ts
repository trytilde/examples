// Linear (optional connection): the poller backfills every issue on its first run and catches what a
// missed delivery lost; the connection's webhook brings changes and removals at once. An issue
// is one row whichever way it arrived. Payloads are the poller's GraphQL shape; a webhook's
// `data` carries the same fields with `labels` as a plain list.
import { linear as linearPipelines, model, source, sql } from "@trytilde/ontology";
import { Factory, TrackerMapping } from "../factory.ts";
import { current, diffedTable, latest } from "../lib.ts";
import { connections } from "../connections.ts";
import { labelled, mappingsOf, means, typeLabel } from "./mappings.ts";
import { labelEventColumns, trackerIssueColumns } from "./shapes.ts";

// Polled every 60s whether or not the connection has a webhook secret (a sync without its
// webhook reconciles only hourly), and the webhook on top: both raw, merged per issue below.
export const linear = source("linear", {
  from: linearPipelines.poll({ connection: connections.linear, interval: "60s" }),
  streams: { users: { current: false }, issues: { current: false } },
});
export const linearHooks = source("linear_hooks", {
  from: linearPipelines.webhook({ connection: connections.linear, route: { Issue: "issues" }, fallback: "other" }),
  streams: { issues: { current: false }, other: { current: false } },
});

export const linearIssuesLatest = latest({
  name: "linear_issues",
  description: "Linear issues: the newest of the poller's and the webhook's state per issue.",
  inputs: [
    { source: linear.issues, key: "(payload->>'id')", ord: "CAST((payload->>'updatedAt') AS TIMESTAMPTZ)" },
    {
      source: linearHooks.issues,
      key: "(payload->'data'->>'id')",
      ord: "CAST((payload->'data'->>'updatedAt') AS TIMESTAMPTZ)",
      payload: "(payload->'data')",
      deleted: "(payload->>'action') = 'remove'",
    },
  ],
});
export const linearUsers = current(linear.users, "linear_users");

/** The poller answers `labels { nodes }`, a webhook a plain list. */
const labelList = (issue: string) => `CASE WHEN jsonb_typeof(${issue}->'labels') = 'array' THEN ${issue}->'labels' ELSE coalesce(${issue}->'labels'->'nodes', '[]'::jsonb) END`;

export const linearIssues = diffedTable({
  name: "linear_issue_rows",
  schema: "staging",
  key: "issue_key",
  description: "Linear issues in the trackers' common shape.",
  columns: trackerIssueColumns,
  gate: ({ changes }) =>
    sql`SELECT 1 FROM ${changes(linearIssuesLatest)} AS changed UNION ALL SELECT 1 FROM ${changes(linearUsers)} AS changed
UNION ALL SELECT 1 FROM ${changes(TrackerMapping)} AS changed UNION ALL SELECT 1 FROM ${changes(Factory)} AS changed LIMIT 1`,
  body: ({ ref }) =>
    sql`WITH m AS (${mappingsOf(ref, "linear")}),
teams AS (SELECT coalesce(linear_teams, ARRAY[]::text[]) AS keys FROM ${ref(Factory)} LIMIT 1)
SELECT 'linear:' || (l.i->>'identifier') AS issue_key, 'linear' AS source, (l.i->>'identifier') AS external_key, (l.i->>'id') AS tracker_id,
       (l.i->>'title') AS title, (l.i->>'description') AS description, (l.i->>'url') AS url, NULL::text AS repository,
       lower(coalesce(u.payload->>'email', u.payload->>'name')) AS reporter, (u.payload->>'name') AS reporter_name, l.labels,
       ${labelled("type", "l.labels")} AS type, ${typeLabel("l.labels")} AS type_label,
       coalesce(${labelled("severity", "l.labels")}, ${means("priority", "(l.i->>'priority')")}) AS severity,
       coalesce(${means("state", "(l.i->'state'->>'type')")}, 'intake') AS source_state,
       CAST((l.i->>'createdAt') AS TIMESTAMPTZ) AS created_at, CAST((l.i->>'updatedAt') AS TIMESTAMPTZ) AS updated_at
FROM (SELECT payload AS i, ARRAY(SELECT lower(n->>'name') FROM jsonb_array_elements(${{ sql: labelList("payload") }}) AS n) AS labels
      FROM ${ref(linearIssuesLatest)}
      WHERE (payload->>'identifier') IS NOT NULL AND coalesce((payload->>'trashed')::boolean, false) = false
        AND (SELECT cardinality(keys) = 0 OR lower(payload->'team'->>'key') = ANY(keys) FROM teams) IS NOT FALSE) l
LEFT JOIN ${ref(linearUsers)} u ON (u.payload->>'id') = coalesce(l.i->'creator'->>'id', l.i->>'creatorId')`,
});

/**
 * Who added which label: Linear's webhook names the actor and, on an update, the label ids the
 * issue had before, so a label of the delivery that was not there before was added by that actor.
 * An issue created with labels got them from its creator.
 */
export const linearLabelEvents = model({
  type: "model",
  name: "linear_label_events",
  schema: "staging",
  materialization: "incremental",
  uniqueKey: "event_key",
  incrementalStrategy: "delete+insert",
  description: "Labels added to Linear issues and who added them, from the webhook's deliveries.",
  columns: labelEventColumns,
  sql: ({ src, changes, isIncremental }) => {
    const rows = (from: { sql: string }) =>
      sql`SELECT DISTINCT ON (event_key) * FROM (
    SELECT concat_ws('|', (payload->'data'->>'identifier'), lower(n->>'name'), (payload->'data'->>'updatedAt')) AS event_key,
           'linear:' || (payload->'data'->>'identifier') AS issue_key, lower(n->>'name') AS label,
           lower(coalesce(payload->'actor'->>'email', payload->'actor'->>'name')) AS actor,
           CAST((payload->'data'->>'updatedAt') AS TIMESTAMPTZ) AS "at"
    FROM ${from} AS delivery, jsonb_array_elements(${{ sql: labelList("(payload->'data')") }}) AS n
    WHERE (payload->'data'->>'identifier') IS NOT NULL
      AND ((payload->>'action') = 'create'
        OR ((payload->>'action') = 'update' AND (payload->'updatedFrom'->'labelIds') IS NOT NULL
            AND NOT (payload->'updatedFrom'->'labelIds') @> jsonb_build_array(n->>'id')))
) labeled ORDER BY event_key`;
    return isIncremental ? rows(changes(linearHooks.issues)) : rows(src(linearHooks.issues));
  },
});
