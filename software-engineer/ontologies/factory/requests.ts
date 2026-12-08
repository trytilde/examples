// Stage requests: the rows that start agents. An issue waits for a stage (lifecycle.ts
// `awaitedStage`), an incident waits for triage; a request exists for it once the stage's start
// rule passes (lifecycle.ts `startReason`: a person's Start, a trigger label an allowed identity
// added, or auto-start). A request's creation is a signal of the environment's own Tilde
// connection (`signals: ["created"]` below, `tilde_ontology.stage_request.created`), delivered at
// least once, and each agent's routine takes the requests of its stage; `beginStage` then moves
// the issue on, and the request goes away. A request that was already there when a version
// first declared the signal emits none: a person presses Start on those.
//
// This is the one place the start rule is written in SQL: nobody runs an action when a tracker
// delivers an issue or GitHub merges a pull request, so it has to be decided over tables.
// test/models.test.ts runs this model against the cases lifecycle.test.ts gives `startReason`.
import { object, signal, type SignalData, sql, type Sql } from "@trytilde/ontology";
import { Factory, StageSettings } from "./factory.ts";
import { Incident } from "./incident.ts";
import { Issue } from "./issue.ts";
import { type StageRequestData, stageRequested, stages } from "./lifecycle.ts";
import { diffedTable, raw, t } from "./lib.ts";
import { PullRequest } from "./pull-request.ts";
import { trackers } from "./sources/index.ts";
import { labelEventNames } from "./sources/shapes.ts";

export const stageRequests = diffedTable({
  name: "stage_requests",
  schema: "factory",
  key: "request_key",
  description: "The stages whose agent should start now: one row per issue or incident, stage and attempt.",
  columns: { request_key: t.string(), subject: t.string(), key: t.string(), stage: t.string(), attempt: t.int(), reason: t.string() },
  body: ({ ref }) => {
    const labelEvents = trackers.map((tracker) => sql`SELECT ${raw(labelEventNames)} FROM ${ref(tracker.labelEvents)}`).reduce((all: Sql, part: Sql) => sql`${all} UNION ALL ${part}`);
    return sql`WITH live AS (SELECT min(auto_start_from) AS since FROM ${ref(Factory)}),
rules AS (
    SELECT stage, coalesce(auto_start, default_auto_start) AS auto_start, coalesce(who, default_who) AS who,
           coalesce(allowed, default_allowed) AS allowed, coalesce(trigger_labels, default_trigger_labels) AS trigger_labels
    FROM ${ref(StageSettings)}
),
label_events AS (${labelEvents}),
i AS (
    SELECT i.issue_key, i.source, i.reporter, i.labels, i.created_at, coalesce(i.attempt, 0) AS attempt, i.start_requested_attempt, i.awaiting,
           (i.state IS NOT NULL OR i.awaiting IS NOT NULL) AS moved,
           CASE WHEN i.source_state IN ('done', 'cancelled') THEN i.source_state ELSE coalesce(i.state, i.source_state) END AS state,
           pr.state AS pull_request_state
    FROM ${ref(Issue)} i LEFT JOIN ${ref(PullRequest)} pr ON pr.pr_key = i.pull_request
),
waiting AS (
    SELECT i.*, CASE WHEN state IN ('done', 'cancelled') THEN NULL
                     WHEN awaiting IS NOT NULL THEN awaiting
                     WHEN state = 'intake' THEN 'triage'
                     WHEN state = 'review' AND pull_request_state = 'merged' THEN 'monitoring' END AS stage
    FROM i
),
decided AS (
    SELECT w.issue_key, w.stage, w.attempt,
           CASE WHEN w.start_requested_attempt = w.attempt THEN 'person'
                WHEN EXISTS (SELECT 1 FROM unnest(w.labels) AS l
                             WHERE l = ANY(r.trigger_labels)
                               AND (r.who = 'anyone' OR EXISTS (SELECT 1 FROM label_events e WHERE e.issue_key = w.issue_key AND e.label = l AND e.actor = ANY(r.allowed)))) THEN 'label'
                WHEN r.auto_start AND (w.moved OR w.created_at >= (SELECT since FROM live))
                     AND (w.source = 'tilde' OR r.who = 'anyone' OR w.reporter = ANY(r.allowed)) THEN 'auto'
           END AS reason
    FROM waiting w JOIN rules r ON r.stage = w.stage
),
incidents AS (
    -- A monitor has no reporter: an incident that is still happening starts triage whenever triage starts by itself.
    SELECT n.incident_key, coalesce(n.attempt, 0) AS attempt,
           CASE WHEN n.start_requested_attempt = coalesce(n.attempt, 0) THEN 'person'
                WHEN r.auto_start AND n.source_state <> 'resolved' AND n.first_seen >= (SELECT since FROM live) THEN 'auto' END AS reason
    FROM ${ref(Incident)} n JOIN rules r ON r.stage = 'triage'
    WHERE n.status IS NULL
)
SELECT concat_ws('|', 'issue', issue_key, stage, attempt::text) AS request_key, 'issue' AS subject, issue_key AS key, stage, attempt, reason
FROM decided WHERE reason IS NOT NULL
UNION ALL
SELECT concat_ws('|', 'incident', incident_key, 'triage', attempt::text), 'incident', incident_key, 'triage', attempt, reason
FROM incidents WHERE reason IS NOT NULL`;
  },
});

export const StageRequest = object("StageRequest", {
  id: "stage_request",
  description: "A stage whose agent should start now on an issue or incident. Its creation is the signal that starts the agent.",
  key: "requestKey",
  source: stageRequests,
  signals: ["created"],
  properties: {
    requestKey: t.string().map(sql`request_key`),
    subject: t.enum("issue", "incident").map(sql`subject`),
    key: t.string().map(sql`key`).describe("The issue's or incident's key"),
    stage: t.enum(...stages).map(sql`stage`),
    attempt: t.int().map(sql`attempt`),
    reason: t.enum("auto", "label", "person").map(sql`reason`),
  },
});

/**
 * The signal the stage agents' routines take. lifecycle.ts names its type and data for the
 * agents, which do not load the ontology's SDK: the two are held together here.
 */
export const stageRequestCreated = signal(StageRequest, "created");
if (stageRequestCreated.type !== stageRequested.type) throw new Error(`lifecycle.ts names the signal ${stageRequested.type}, the ontology emits ${stageRequestCreated.type}`);
export const signalData = (data: SignalData<typeof StageRequest>): StageRequestData => data;
