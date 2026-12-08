// The Tilde threads the factory's agents run in (Tilde's registry events). Lake-only, except that
// a thread row is kept per thread (the Thread view has no actions: a stage's run names its
// thread, not the reverse). The repositories the factory works on are its settings (factory.ts).
import { object, sql, transactionalView } from "@trytilde/ontology";
import { recomputedCellTable, t } from "./lib.ts";
import { tildeInference, tildeInvocations, tildeRuns, tildeThreads } from "./sources/tilde.ts";

export const threadRows = recomputedCellTable({
  name: "thread_rows",
  key: "thread_id",
  description: "A Tilde chat thread with its latest run, activity times and inference usage.",
  columns: {
    thread_id: t.string(),
    title: t.string(),
    agent_id: t.string(),
    objective: t.string().optional(),
    started_at: t.timestamp().optional(),
    last_activity_at: t.timestamp().optional(),
    tokens: t.int(),
    cost_micros: t.int(),
    model: t.string().optional(),
    derived_status: t.string(),
  },
  rows: ({ ref, filter }) =>
    sql`WITH th AS (
    SELECT (payload->>'id') AS thread_id, coalesce(payload->>'title', '') AS title, (payload->>'primary_agent_id') AS agent_id
    FROM ${ref(tildeThreads)} WHERE ${filter("payload->>'id'")}
),
inv AS (
    SELECT (payload->>'thread_id') AS thread_id, (payload->>'run_id') AS run_id, (payload->>'status') AS status,
           CAST((payload->>'started_at') AS TIMESTAMPTZ) AS started_at, CAST((payload->>'ended_at') AS TIMESTAMPTZ) AS ended_at
    FROM ${ref(tildeInvocations)} WHERE (payload->>'thread_id') IN (SELECT thread_id FROM th)
),
-- A pending invocation has not started: it is the newest.
last_inv AS (SELECT DISTINCT ON (thread_id) * FROM inv ORDER BY thread_id, coalesce(started_at, TIMESTAMPTZ '9999-12-31') DESC),
times AS (SELECT thread_id, min(started_at) AS started_at, max(coalesce(ended_at, started_at)) AS last_activity_at FROM inv GROUP BY 1),
run AS (
    SELECT (payload->>'id') AS run_id, (payload->>'status') AS status, (payload->>'objective') AS objective
    FROM ${ref(tildeRuns)} WHERE (payload->>'thread_id') IN (SELECT thread_id FROM th)
),
usage AS (
    SELECT (payload->>'thread_id') AS thread_id,
           sum(coalesce(CAST((payload->>'input_tokens') AS BIGINT), 0) + coalesce(CAST((payload->>'output_tokens') AS BIGINT), 0)) AS tokens,
           sum(coalesce(CAST((payload->>'cost_micros') AS BIGINT), 0)) AS cost_micros,
           (array_agg((payload->>'model') ORDER BY CAST((payload->>'created_at') AS TIMESTAMPTZ) DESC))[1] AS model,
           max(CAST((payload->>'created_at') AS TIMESTAMPTZ)) AS last_request_at
    FROM ${ref(tildeInference)} WHERE (payload->>'thread_id') IN (SELECT thread_id FROM th) GROUP BY 1
)
SELECT th.thread_id, th.title, th.agent_id, r.objective, times.started_at,
       greatest(times.last_activity_at, usage.last_request_at) AS last_activity_at,
       coalesce(usage.tokens, 0) AS tokens, coalesce(usage.cost_micros, 0) AS cost_micros, usage.model,
       CASE WHEN li.thread_id IS NULL OR li.status = 'pending' THEN 'queued'
            WHEN r.status IN ('active', 'suspending') THEN 'running'
            WHEN r.status = 'waiting' THEN 'needs_you'
            WHEN r.status = 'failed' OR li.status = 'failed' THEN 'failed'
            ELSE 'done' END AS derived_status
FROM th
LEFT JOIN last_inv li USING (thread_id)
LEFT JOIN run r ON r.run_id = li.run_id
LEFT JOIN times USING (thread_id)
LEFT JOIN usage USING (thread_id)`,
  touched: ({ changes }) =>
    sql`SELECT (payload->>'id') AS k FROM ${changes(tildeThreads)} AS changed
UNION SELECT (payload->>'thread_id') FROM ${changes(tildeInvocations)} AS changed
UNION SELECT (payload->>'thread_id') FROM ${changes(tildeRuns)} AS changed
UNION SELECT (payload->>'thread_id') FROM ${changes(tildeInference)} AS changed`,
});

export const Thread = object("Thread", {
  id: "thread",
  description: "A Tilde chat thread: the conversation an agent works in.",
  key: "threadId",
  source: threadRows,
  properties: {
    threadId: t.string().map(sql`thread_id`),
    title: t.string().map(sql`title`),
    agentId: t.string().map(sql`agent_id`).describe("The registry agent the thread belongs to"),
    objective: t.string().optional().map(sql`objective`),
    startedAt: t.timestamp().optional().map(sql`started_at`),
    lastActivityAt: t.timestamp().optional().map(sql`last_activity_at`),
    tokens: t.int().map(sql`tokens`),
    costMicros: t.int().map(sql`cost_micros`).describe("Inference cost in millionths of a US dollar"),
    model: t.string().optional().map(sql`model`),
    derivedStatus: t.enum("running", "needs_you", "queued", "done", "failed").map(sql`derived_status`),
  },
});

export const ThreadView = transactionalView("Thread", { key: "thread_id", tables: { threads: threadRows }, dependsOn: { objects: [Thread] } });
