// CloudWatch alarms through the AWS connection (optional connection). An alarm is an incident from
// the first time it fires and stays one after it recovers (its history says it fired), so what
// triage decided about it survives. Until ./monitoring.ts names the region, the streams are
// idle webhooks nothing delivers to. An alarm's repository is the one with the longest of its
// alarm prefixes the alarm's name starts with.
import { cloudwatch as cloudwatchPipelines, model, source, sql, webhook } from "@trytilde/ontology";
import { Repository } from "../factory.ts";
import { awsTime, diffedTable, t } from "../lib.ts";
import { connections } from "../connections.ts";
import { cloudwatchPolling as config } from "./monitoring.ts";
import { incidentColumns } from "./shapes.ts";


export const aws = source("aws", {
  from: config
    ? cloudwatchPipelines.poll({ connection: connections.aws, region: config.region, interval: "60s", backfill: { start: "24h" } })
    : webhook({ keyHeader: "x-tilde-key" }),
  // The alarms' current state; the history is a log.
  streams: { alarms: {}, alarm_history: { current: false } },
});

export const cloudwatchAlarms = aws.alarms;

/** Every state change CloudWatch recorded for an alarm, kept for good: what says an alarm fired after it recovered. */
export const alarmStateChanges = model({
  type: "model",
  name: "alarm_state_changes",
  schema: "staging",
  materialization: "incremental",
  uniqueKey: "change_key",
  incrementalStrategy: "delete+insert",
  description: "CloudWatch alarm state changes, from the alarm history.",
  columns: { change_key: t.string(), alarm: t.string(), account_id: t.string().optional(), at: t.timestamp(), new_state: t.string() },
  sql: ({ src, changes, isIncremental }) => {
    const rows = (from: { sql: string }) =>
      sql`SELECT DISTINCT concat_ws('|', (payload->>'account_id'), (payload->>'AlarmName'), (payload->>'Timestamp')) AS change_key, (payload->>'AlarmName') AS alarm, (payload->>'account_id') AS account_id,
       ${{ sql: awsTime("payload->>'Timestamp'") }} AS "at", (payload->'HistoryData'->'newState'->>'stateValue') AS new_state
FROM ${from} AS item WHERE (payload->>'HistoryItemType') = 'StateUpdate' AND (payload->'HistoryData'->'newState'->>'stateValue') IS NOT NULL`;
    return isIncremental ? rows(changes(aws.alarm_history)) : rows(src(aws.alarm_history));
  },
});

export const cloudwatchIncidents = diffedTable({
  name: "cloudwatch_incident_rows",
  schema: "staging",
  key: "incident_key",
  description: "CloudWatch alarms that have fired, in the incidents' common shape.",
  columns: incidentColumns,
  gate: ({ changes }) =>
    sql`SELECT 1 FROM ${changes(cloudwatchAlarms)} AS changed UNION ALL SELECT 1 FROM ${changes(alarmStateChanges)} AS changed
UNION ALL SELECT 1 FROM ${changes(Repository)} AS changed LIMIT 1`,
  body: ({ ref }) =>
    sql`WITH a AS (
    SELECT (payload->>'AlarmName') AS name, (payload->>'account_id') AS account_id, (payload->>'AlarmDescription') AS description,
           (payload->>'StateValue') AS state, (payload->>'StateReason') AS reason, ${{ sql: awsTime("payload->>'StateUpdatedTimestamp'") }} AS state_updated_at
    FROM ${ref(cloudwatchAlarms)}
),
fired AS (
    SELECT account_id, alarm, min("at") AS first_fired, max("at") AS last_fired, count(*) AS times
    FROM ${ref(alarmStateChanges)} WHERE new_state = 'ALARM' GROUP BY 1, 2
)
SELECT 'cloudwatch:' || concat_ws(':', a.account_id, a.name) AS incident_key, 'cloudwatch' AS source, a.name AS external_key,
       coalesce(a.description, a.name) AS title, a.reason AS detail, NULL::text AS url, a.name AS scope,
       (SELECT r.full_name FROM ${ref(Repository)} r, unnest(r.alarm_prefixes) AS p WHERE starts_with(a.name, p) ORDER BY length(p) DESC, r.full_name LIMIT 1) AS repository,
       'P1' AS severity, CASE WHEN a.state = 'ALARM' THEN 'firing' ELSE 'resolved' END AS source_state,
       f.times AS events, NULL::bigint AS users,
       coalesce(f.first_fired, a.state_updated_at) AS first_seen,
       CASE WHEN a.state = 'ALARM' THEN a.state_updated_at ELSE coalesce(f.last_fired, a.state_updated_at) END AS last_seen
FROM a LEFT JOIN fired f ON f.alarm = a.name AND f.account_id IS NOT DISTINCT FROM a.account_id
WHERE a.state = 'ALARM' OR f.alarm IS NOT NULL`,
});
