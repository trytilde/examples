// The ontology's models, run on an in-process Postgres over deliveries shaped like the
// providers' own (./lake.ts): tracker issues and incidents become rows of the common shapes, the
// start rule in SQL decides what lifecycle.ts decides, and the board shows what the lifecycle
// says. The factory's settings are its data: what the Settings space saves (the tracker mappings,
// the repositories' Sentry projects and alarm prefixes) changes how sources read with no deploy.
// The tailored project covers the pipelines a new factory leaves idle (Sentry and CloudWatch
// polled).
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { before, test } from "node:test";
import { defaultMappings } from "../ontologies/factory/defaults.ts";
import type { StageRule } from "../ontologies/factory/lifecycle.ts";
import { stages } from "../ontologies/factory/lifecycle.ts";
import { type StartCase, startCases } from "./fixtures/start-cases.ts";
import { defaultIR, evaluate, lake, tailored as tailoredFiles, tailoredProject } from "./lake.ts";

type Lake = Awaited<ReturnType<typeof lake>>;
const LIVE = "2026-11-01T00:00:00Z";
const FRESH = "2026-11-10T09:00:00Z";
const OLD = "2026-06-01T09:00:00Z";

/** A factory as its reference data makes it, live since LIVE (`saveFactory`), with these default start rules. */
async function factory(l: Lake, rules: (stage: string) => StageRule) {
  await l.deliver("raw_ingress__factory", { key: "factory" }, "factory");
  for (const stage of stages) await l.deliver("raw_ingress__stage_defaults", { stage, ...rules(stage) }, stage);
  for (const mapping of defaultMappings) await l.deliver("raw_ingress__tracker_mappings", mapping, mapping.key);
  l.set("factory", "factory", { name: "Acme", autoStartFrom: LIVE });
}

/** A repository as `saveRepository` makes it. */
const repository = (fullName: string, fields: Record<string, unknown> = {}) => ({
  repositoryId: fullName,
  fullName,
  defaultBranch: "main",
  install: [],
  test: [],
  lint: [],
  sentryProjects: [],
  alarmPrefixes: [],
  ...fields,
});

const githubIssue = (number: number, fields: { labels?: string[]; login?: string; created?: string; state?: string; state_reason?: string; title?: string }) => ({
  action: "opened",
  repository: { full_name: "acme/api" },
  sender: { login: fields.login ?? "contributor" },
  issue: {
    number,
    node_id: `I_${number}`,
    title: fields.title ?? `Issue ${number}`,
    body: "It breaks.",
    html_url: `https://github.com/acme/api/issues/${number}`,
    state: fields.state ?? "open",
    state_reason: fields.state_reason ?? null,
    user: { login: fields.login ?? "contributor" },
    labels: (fields.labels ?? []).map((name) => ({ name })),
    created_at: fields.created ?? FRESH,
    updated_at: fields.created ?? FRESH,
  },
});

const requests = (l: Lake) => l.rows<{ key: string; stage: string; attempt: number; reason: string }>("SELECT key, stage, attempt::int AS attempt, reason FROM stage_requests ORDER BY key");

test("stage_requests decides every start case as startReason does", async () => {
  // One lake per rule: a stage has one rule, and every issue here waits for triage.
  const byRule = new Map<string, StartCase[]>();
  for (const c of startCases) byRule.set(JSON.stringify(c.rule), [...(byRule.get(JSON.stringify(c.rule)) ?? []), c]);
  for (const cases of byRule.values()) {
    const l = await lake(defaultIR());
    await factory(l, () => cases[0].rule);
    const keys: string[] = [];
    for (const [i, c] of cases.entries()) {
      const number = i + 1;
      if (c.facts.reporter === null) {
        // An issue made in Tilde: the Factory view's own object.
        l.create("native_issue", { nativeId: `n${number}`, number, key: `FAC-${number}`, title: c.name, createdBy: "user:1", channel: "board", createdAt: c.facts.fresh ? FRESH : OLD });
        keys.push(`tilde:FAC-${number}`);
      } else {
        const issue = githubIssue(number, { labels: c.facts.labels.map((x) => x.name), login: c.facts.reporter, created: c.facts.fresh ? FRESH : OLD });
        await l.deliver("raw_github__issues", issue);
        for (const label of c.facts.labels)
          if (label.addedBy) await l.deliver("raw_github__issues", { ...issue, action: "labeled", label: { name: label.name }, sender: { login: label.addedBy } });
        keys.push(`github:acme/api#${number}`);
      }
      if (c.facts.requested) l.set("issue", keys[i], { startRequestedAttempt: 0 });
    }
    await l.run();
    const made = new Map((await requests(l)).map((r) => [r.key, r]));
    for (const [i, c] of cases.entries()) {
      const request = made.get(keys[i]);
      assert.equal(request?.reason ?? null, c.expected, c.name);
      if (request) assert.deepEqual([request.stage, request.attempt], ["triage", 0], c.name);
    }
    await l.close();
  }
});

test("an issue's requests and its card follow it through the lifecycle", async () => {
  const l = await lake(defaultIR());
  const auto: StageRule = { autoStart: true, who: "anyone", allowed: [], triggerLabels: [] };
  await factory(l, (stage) => (stage === "in_progress" ? { ...auto, autoStart: false } : auto));
  const key = "github:acme/api#7";
  await l.deliver("raw_github__issues", githubIssue(7, { labels: ["bug", "P1"], title: "Checkout fails for cancelled orders" }));
  l.create("repository", repository("acme/api", { project: "Platform", description: "API" }));
  const card = async () => (await l.rows<Record<string, string | null>>("SELECT * FROM board_rows WHERE id = $1", key))[0];

  await l.run();
  assert.deepEqual(await requests(l), [{ key, stage: "triage", attempt: 0, reason: "auto" }]);
  let row = await card();
  // The tracker's labels type and rate it until triage does.
  assert.deepEqual([row.state, row.run, row.type, row.type_origin, row.severity, row.repo, row.project, row.tracker_key], ["intake", "idle", "bug", "source", "P1", "api", "Platform", "acme/api#7"]);

  // The Triager began (beginStage) and accepted (submitTriage): the card stays in Triage until the Planner picks it up.
  l.create("stage_run", { runId: "r1", issue: key, stage: "triage", attempt: 0, thread: "t-triage", agent: "agent:triager", status: "done", startedAt: FRESH, endedAt: FRESH });
  l.set("issue", key, { state: "triage", awaiting: "planning", attempt: 1, type: "bug", typeSetBy: "agent", severity: "P0" });
  await l.run();
  assert.deepEqual(await requests(l), [{ key, stage: "planning", attempt: 1, reason: "auto" }]);
  row = await card();
  assert.deepEqual([row.state, row.awaiting, row.run, row.type_origin, row.severity], ["triage", "planning", "idle", "classifier", "P0"]);

  // The Planner's plan asks for the build, which this factory does not start by itself: the card needs a person.
  l.create("stage_run", { runId: "r2", issue: key, stage: "planning", attempt: 1, thread: "t-plan", agent: "agent:planner", status: "done", startedAt: FRESH, endedAt: FRESH });
  l.set("issue", key, { state: "planning", awaiting: "in_progress", attempt: 2 });
  await l.run();
  assert.deepEqual(await requests(l), []);
  assert.deepEqual([(await card()).state, (await card()).run], ["planning", "needs_you"]);

  // A person presses Start (startStage).
  l.set("issue", key, { startRequestedAttempt: 2 });
  await l.run();
  assert.deepEqual(await requests(l), [{ key, stage: "in_progress", attempt: 2, reason: "person" }]);

  // The Engineer runs, then opens the pull request; the Reviewer approves; the card waits in Review for the merge.
  const pull = (merged: boolean) => ({
    repository: { full_name: "acme/api" },
    pull_request: { number: 9, title: "fix(orders): guard", html_url: "https://github.com/acme/api/pull/9", state: merged ? "closed" : "open", merged_at: merged ? FRESH : null, draft: false, user: { login: "factory[bot]" }, head: { ref: "factory/api-7-guard", sha: "abc" }, base: { ref: "main" }, additions: 4, deletions: 1, changed_files: 2, created_at: FRESH, updated_at: merged ? "2026-11-10T10:00:00Z" : FRESH },
  });
  await l.deliver("raw_github__pull_requests", pull(false));
  l.create("stage_run", { runId: "r3", issue: key, stage: "in_progress", attempt: 2, thread: "t-build", agent: "agent:engineer", status: "done", startedAt: FRESH, endedAt: FRESH });
  l.create("stage_run", { runId: "r4", issue: key, stage: "review", attempt: 3, thread: "t-review", agent: "agent:reviewer", status: "needs_you", activity: null, startedAt: FRESH });
  l.set("issue", key, { state: "review", awaiting: null, attempt: 3, pullRequest: "acme/api#9" });
  await l.run();
  assert.deepEqual(await requests(l), []);
  row = await card();
  assert.deepEqual([row.state, row.run, row.agent, row.thread_id, row.pull_request], ["review", "needs_you", "Reviewer", "t-review", "acme/api#9"]);

  // GitHub merges: nobody runs an action, the request for monitoring comes from the model.
  await l.deliver("raw_github__pull_requests", pull(true));
  await l.run();
  assert.deepEqual(await requests(l), [{ key, stage: "monitoring", attempt: 3, reason: "auto" }]);

  // The tracker closes the issue: it is done here whatever the factory had it at, and nothing more starts.
  await l.deliver("raw_github__issues", { ...githubIssue(7, { state: "closed", created: FRESH }), action: "closed", issue: { ...githubIssue(7, { state: "closed" }).issue, updated_at: "2026-11-11T00:00:00Z" } });
  await l.run();
  assert.deepEqual(await requests(l), []);
  assert.deepEqual([(await card()).state, (await card()).run], ["done", "done"]);
  await l.close();
});

let tailored: ReturnType<typeof defaultIR>;
before(() => {
  tailored = evaluate(tailoredProject(tailoredFiles, "ontology"));
  // `task ontology:compile` has Tilde's compiler check this one too.
  writeFileSync(new URL("../build/tailored.ir.json", import.meta.url), JSON.stringify(tailored));
});

test("Linear reads by the factory's teams, label mappings, priorities and states, and keeps who labelled what", async () => {
  const l = await lake(defaultIR());
  await factory(l, (stage) => ({ autoStart: stage !== "in_progress", who: "restricted", allowed: ["ann@acme.com"], triggerLabels: ["factory:go"] }));
  // As the Settings space saves them (`saveFactory`, `saveMappings`).
  l.set("factory", "factory", { linearTeams: ["eng", "ops"] });
  l.set("tracker_mapping", "linear:severity:P0", { labels: ["outage"] });
  const issue = (identifier: string, team: string, fields: Record<string, unknown> = {}) => ({
    id: `id-${identifier}`,
    identifier,
    title: `${identifier} title`,
    description: null,
    url: `https://linear.app/acme/issue/${identifier}`,
    priority: 2,
    createdAt: FRESH,
    updatedAt: FRESH,
    trashed: false,
    state: { type: "unstarted" },
    team: { key: team },
    creator: { id: "u1" },
    labels: { nodes: [{ id: "l1", name: "Bug" }] },
    ...fields,
  });
  await l.deliver("raw_linear__users", { id: "u1", name: "Ann", email: "Ann@acme.com" }, "u1");
  await l.deliver("raw_linear__issues", issue("ENG-1", "ENG"));
  await l.deliver("raw_linear__issues", issue("ENG-2", "ENG", { state: { type: "started" }, priority: 0, labels: { nodes: [{ id: "l9", name: "outage" }] }, creator: { id: "u2" } }));
  await l.deliver("raw_linear__issues", issue("SALES-1", "SALES"));
  await l.deliver("raw_linear__issues", issue("OPS-3", "OPS", { creator: { id: "u2" } }));
  // The webhook: OPS-3 gets `factory:go` from Ann, and ENG-9 arrives and is then removed.
  const hook = (action: string, data: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({ action, type: "Issue", actor: { id: "u1", name: "Ann", email: "ann@acme.com" }, data, ...extra });
  await l.deliver("raw_linear_hooks__issues", hook("update", { ...issue("OPS-3", "OPS"), creator: undefined, creatorId: "u2", updatedAt: "2026-11-10T10:00:00Z", labels: [{ id: "l1", name: "Bug" }, { id: "l2", name: "factory:go" }] }, { updatedFrom: { labelIds: ["l1"] } }));
  await l.deliver("raw_linear_hooks__issues", hook("create", issue("ENG-9", "ENG", { labels: [] })));
  await l.deliver("raw_linear_hooks__issues", hook("remove", issue("ENG-9", "ENG", { labels: [], updatedAt: "2026-11-10T11:00:00Z" })));
  await l.run();

  const rows = await l.rows<Record<string, unknown>>("SELECT issue_key, type, type_label, severity, source_state, reporter, labels FROM issue_rows ORDER BY issue_key");
  assert.deepEqual(
    rows.map((r) => [r.issue_key, r.type, r.severity, r.source_state, r.reporter]),
    [
      ["linear:ENG-1", "bug", "P1", "intake", "ann@acme.com"],
      // A label outranks the priority for severity; Linear's "started" places it in progress.
      ["linear:ENG-2", null, "P0", "in_progress", null],
      ["linear:OPS-3", "bug", "P1", "intake", null],
    ],
  );
  assert.deepEqual(await l.rows("SELECT issue_key, label, actor FROM linear_label_events ORDER BY 1, 2"), [{ issue_key: "linear:OPS-3", label: "factory:go", actor: "ann@acme.com" }]);
  // Ann's own issue starts triage by itself; a stranger's issue only through Ann's label; ENG-2 waits for nothing.
  assert.deepEqual(await requests(l), [
    { key: "linear:ENG-1", stage: "triage", attempt: 0, reason: "auto" },
    { key: "linear:OPS-3", stage: "triage", attempt: 0, reason: "label" },
  ]);
  await l.close();
});

test("incidents show on the board until triage attaches them, and then as their issue's source", async () => {
  const l = await lake(tailored);
  await factory(l, () => ({ autoStart: true, who: "anyone", allowed: [], triggerLabels: [] }));
  l.set("tracker_mapping", "github:type:bug", { labels: ["bug", "type: bug"] });
  // Which incidents are whose: the longest alarm prefix wins.
  l.create("repository", repository("acme/api", { sentryProjects: ["acme-api"], alarmPrefixes: ["api-", "alb-5xx"] }));
  l.create("repository", repository("acme/web", { sentryProjects: ["acme-web"], alarmPrefixes: ["alb-"] }));
  await l.deliver("raw_sentry__issues", { id: "4711", shortId: "ACME-API-1F3", title: "TypeError: warehouse is undefined", culprit: "cancelOrder", permalink: "https://acme.sentry.io/issues/4711", project: { slug: "acme-api" }, level: "error", status: "unresolved", count: "4210", userCount: "37", firstSeen: FRESH, lastSeen: FRESH }, "4711");
  await l.deliver("raw_sentry__issues", { id: "12", shortId: "ACME-WEB-9", title: "Old noise", project: { slug: "acme-web" }, level: "warning", status: "unresolved", count: "3", userCount: "1", firstSeen: OLD, lastSeen: OLD }, "12");
  await l.deliver("raw_aws__alarms", { AlarmName: "alb-5xx-high", AlarmArn: "arn:alb", AlarmDescription: "ALB 5xx above 2%", StateValue: "OK", StateReason: "back to normal", StateUpdatedTimestamp: 1794300000, account_id: "111" }, "arn:alb");
  await l.deliver("raw_aws__alarm_history", { AlarmName: "alb-5xx-high", account_id: "111", Timestamp: 1794290000, HistoryItemType: "StateUpdate", HistoryData: { newState: { stateValue: "ALARM" } } });
  await l.deliver("raw_aws__alarms", { AlarmName: "never-fired", AlarmArn: "arn:quiet", StateValue: "OK", StateUpdatedTimestamp: 1794300000, account_id: "111" }, "arn:quiet");
  await l.deliver("raw_github__issues", githubIssue(30, { title: "cancelOrder throws without a warehouse", labels: ["type: bug"] }));
  await l.run();

  const incidents = await l.rows<Record<string, unknown>>("SELECT incident_key, source, repository, severity, source_state, events::int AS events FROM incident_rows ORDER BY 1");
  assert.deepEqual(incidents, [
    // An alarm that fired and recovered is still an incident; one that never fired is not.
    { incident_key: "cloudwatch:111:alb-5xx-high", source: "cloudwatch", repository: "acme/api", severity: "P1", source_state: "resolved", events: 1 },
    { incident_key: "sentry:12", source: "sentry", repository: "acme/web", severity: "P3", source_state: "unresolved", events: 3 },
    { incident_key: "sentry:4711", source: "sentry", repository: "acme/api", severity: "P2", source_state: "unresolved", events: 4210 },
  ]);
  // Only what is happening now, and began after the factory went live, starts triage by itself.
  assert.deepEqual(await requests(l), [
    { key: "github:acme/api#30", stage: "triage", attempt: 0, reason: "auto" },
    { key: "sentry:4711", stage: "triage", attempt: 0, reason: "auto" },
  ]);
  const board = () => l.rows<Record<string, unknown>>("SELECT id, kind, key, source, state, type, tracker_key, events::int AS events FROM board_rows ORDER BY id");
  assert.deepEqual((await board()).map((r) => [r.id, r.kind, r.state]), [
    ["cloudwatch:111:alb-5xx-high", "incident", "intake"],
    ["github:acme/api#30", "issue", "intake"],
    ["sentry:12", "incident", "intake"],
    ["sentry:4711", "incident", "intake"],
  ]);

  // The Triager files (finds) acme/api#30 for the Sentry issue and dismisses the old noise.
  l.set("incident", "sentry:4711", { status: "attached", issue: "github:acme/api#30", primary: true, triageThread: "t1", triageStatus: "done" });
  l.set("incident", "sentry:12", { status: "dismissed", triageThread: "t2", triageStatus: "done" });
  await l.run();
  assert.deepEqual(await board(), [
    { id: "cloudwatch:111:alb-5xx-high", kind: "incident", key: "alb-5xx-high", source: "cloudwatch", state: "intake", type: "incident", tracker_key: null, events: 1 },
    // The issue's card now shows the incident it was filed for as its source, and itself as the tracker issue.
    { id: "github:acme/api#30", kind: "issue", key: "ACME-API-1F3", source: "sentry", state: "intake", type: "bug", tracker_key: "acme/api#30", events: 4210 },
    { id: "sentry:12", kind: "incident", key: "ACME-WEB-9", source: "sentry", state: "cancelled", type: "incident", tracker_key: null, events: 3 },
  ]);
  assert.deepEqual((await requests(l)).map((r) => r.key), ["github:acme/api#30"]);
  // The threads grid knows which card each triage thread worked.
  await l.deliver("raw_tilde__public_chat_threads", { id: "t1", title: "Triage: sentry:4711", primary_agent_id: "a-triager" }, "t1");
  await l.run();
  assert.deepEqual(await l.rows("SELECT id, agent, stage, issue_key, status FROM thread_grid"), [{ id: "t1", agent: "Triager", stage: "triage", issue_key: null, status: "done" }]);
  await l.close();
});
