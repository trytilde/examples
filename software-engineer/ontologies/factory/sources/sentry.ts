// Sentry (optional connection): polled issues (the first run backfills those seen in the last 90 days)
// and the connection's internal-integration webhook. Until ./monitoring.ts names the Sentry
// organization, the streams are idle webhooks nothing delivers to, so the models have their
// tables. An issue's repository is the one whose Sentry projects name its project.
import { sentry as sentryPipelines, source, sql, webhook } from "@trytilde/ontology";
import { Repository } from "../factory.ts";
import { diffedTable, latest } from "../lib.ts";
import { connections } from "../connections.ts";
import { sentryPolling as config } from "./monitoring.ts";
import { incidentColumns } from "./shapes.ts";

export const sentry = source("sentry", {
  from: config
    ? sentryPipelines.poll({ connection: connections.sentry, organization: config.organization, projects: config.projects, baseUrl: config.baseUrl, interval: "60s" })
    : webhook({ keyHeader: "x-tilde-key" }),
  streams: { issues: { current: false } },
});
export const sentryHooks = source("sentry_hooks", {
  from: config
    ? sentryPipelines.webhook({ connection: connections.sentry, route: { issue: "issues" }, fallback: "other" })
    : webhook({ keyHeader: "x-tilde-key" }),
  streams: config ? { issues: { current: false }, other: { current: false } } : { issues: { current: false } },
});

/** Sentry issues carry no update time: the last one ingested is the current state. */
export const sentryIssues = latest({
  name: "sentry_issues",
  description: "Sentry issues: the newest of the poller's and the webhook's state per issue.",
  inputs: [
    { source: sentry.issues, key: "(payload->>'id')" },
    { source: sentryHooks.issues, key: "(payload->'data'->'issue'->>'id')", payload: "(payload->'data'->'issue')" },
  ],
});

export const sentryIncidents = diffedTable({
  name: "sentry_incident_rows",
  schema: "staging",
  key: "incident_key",
  description: "Sentry issues in the incidents' common shape.",
  columns: incidentColumns,
  gate: ({ changes }) => sql`SELECT 1 FROM ${changes(sentryIssues)} AS changed UNION ALL SELECT 1 FROM ${changes(Repository)} AS changed LIMIT 1`,
  body: ({ ref }) =>
    sql`SELECT 'sentry:' || (payload->>'id') AS incident_key, 'sentry' AS source, coalesce(payload->>'shortId', payload->>'id') AS external_key,
       (payload->>'title') AS title, (payload->>'culprit') AS detail, coalesce(payload->>'permalink', payload->>'web_url') AS url,
       coalesce(payload->'project'->>'slug', '') AS scope,
       (SELECT r.full_name FROM ${ref(Repository)} r WHERE lower(payload->'project'->>'slug') = ANY(r.sentry_projects) ORDER BY r.full_name LIMIT 1) AS repository,
       CASE (payload->>'level') WHEN 'fatal' THEN 'P1' WHEN 'error' THEN 'P2' ELSE 'P3' END AS severity,
       CASE WHEN (payload->>'status') IN ('resolved', 'ignored', 'archived') THEN 'resolved' ELSE 'unresolved' END AS source_state,
       (payload->>'count')::bigint AS events, (payload->>'userCount')::bigint AS users,
       (payload->>'firstSeen')::timestamptz AS first_seen, (payload->>'lastSeen')::timestamptz AS last_seen
FROM ${ref(sentryIssues)} WHERE (payload->>'firstSeen') IS NOT NULL`,
});
