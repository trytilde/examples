// The lifecycle's rules as functions: what a result does to an issue, which stage an issue waits
// for, and when a stage's agent starts. models.test.ts holds the SQL to the same cases.
import assert from "node:assert/strict";
import { test } from "node:test";
import { awaitedStage, effectiveState, parseTrigger, type StageRule, type StartFacts, stageOf, stages, startReason, transition, triggerTemplate } from "../ontologies/factory/lifecycle.ts";
import { startCases } from "./fixtures/start-cases.ts";

test("a result names the stage the issue then waits for, the end it reaches, or leaves it with the run", () => {
  const next = (stage: string, decision: string) => transition({ stage, decision } as never);
  // The forward path.
  assert.deepEqual(next("triage", "accept"), { next: "planning", run: "done" });
  assert.deepEqual(next("planning", "plan"), { next: "in_progress", run: "done" });
  assert.deepEqual(next("in_progress", "pull_request"), { next: "review", run: "done" });
  // An approved pull request waits for a person's merge: the issue stays with the Reviewer's run.
  assert.deepEqual(next("review", "approve"), { next: null, run: "needs_you" });
  assert.deepEqual(next("monitoring", "healthy"), { next: "done", run: "done" });
  // Going back.
  assert.deepEqual(next("planning", "send_back"), { next: "triage", run: "done" });
  assert.deepEqual(next("in_progress", "send_back"), { next: "planning", run: "done" });
  assert.deepEqual(next("review", "request_changes"), { next: "in_progress", run: "done" });
  assert.deepEqual(next("monitoring", "regressed"), { next: "in_progress", run: "done" });
  // Waiting on a person.
  assert.deepEqual(next("triage", "needs_info"), { next: null, run: "needs_you" });
  assert.deepEqual(next("in_progress", "blocked"), { next: null, run: "blocked" });
  // Ways out.
  assert.deepEqual(next("triage", "duplicate"), { next: "cancelled", run: "done" });
  assert.deepEqual(next("triage", "cancel"), { next: "cancelled", run: "done" });
});

test("no result skips a stage forward, and every stage can be reached", () => {
  const order = [...stages];
  const reached = new Set<string>(["triage"]);
  const decisions: Record<string, string[]> = {
    triage: ["accept", "needs_info", "duplicate", "cancel"],
    planning: ["plan", "needs_info", "send_back"],
    in_progress: ["pull_request", "blocked", "send_back"],
    review: ["approve", "request_changes"],
    monitoring: ["healthy", "regressed"],
  };
  for (const stage of order)
    for (const decision of decisions[stage]) {
      const { next } = transition({ stage, decision } as never);
      if (next === null || next === "done" || next === "cancelled") continue;
      reached.add(next);
      assert.ok(order.indexOf(next) <= order.indexOf(stage) + 1, `${stage}/${decision} jumps to ${next}`);
    }
  // Monitoring is reached by the merge, not by a result.
  assert.deepEqual([...reached].sort(), ["in_progress", "planning", "review", "triage"]);
});

test("an issue waits for triage in Intake, for what a result named, and for monitoring once its pull request merged", () => {
  assert.equal(awaitedStage({ state: "intake", awaiting: null }), "triage");
  assert.equal(awaitedStage({ state: "triage", awaiting: null }), null);
  assert.equal(awaitedStage({ state: "triage", awaiting: "planning" }), "planning");
  assert.equal(awaitedStage({ state: "review", awaiting: null, pullRequestState: "open" }), null);
  assert.equal(awaitedStage({ state: "review", awaiting: null, pullRequestState: "merged" }), "monitoring");
  // Requested changes outrank a merge that happened meanwhile.
  assert.equal(awaitedStage({ state: "review", awaiting: "in_progress", pullRequestState: "merged" }), "in_progress");
  assert.equal(awaitedStage({ state: "done", awaiting: "planning" }), null);
  assert.equal(awaitedStage({ state: "cancelled", awaiting: null }), null);
});

test("a tracker closing an issue closes it here; otherwise what the factory set stands", () => {
  assert.equal(effectiveState({ state: null, sourceState: "intake" }), "intake");
  assert.equal(effectiveState({ state: "review", sourceState: "intake" }), "review");
  assert.equal(effectiveState({ state: "review", sourceState: "done" }), "done");
  assert.equal(effectiveState({ state: "planning", sourceState: "cancelled" }), "cancelled");
  // A tracker that says "started" places an issue the factory has not touched.
  assert.equal(effectiveState({ state: null, sourceState: "in_progress" }), "in_progress");
  assert.equal(stageOf("intake"), "triage");
  assert.equal(stageOf("done"), undefined);
});

test("the start rule: a person's Start, an allowed identity's trigger label, auto-start for an allowed reporter", () => {
  for (const c of startCases) assert.equal(startReason(c.rule, c.facts), c.expected, c.name);
});

test("identities and labels compare case-insensitively", () => {
  const rule: StageRule = { autoStart: true, who: "restricted", allowed: ["maintainer"], triggerLabels: ["factory:go"] };
  const facts: StartFacts = { requested: false, fresh: true, reporter: "Maintainer", labels: [{ name: "Factory:Go", addedBy: "MAINTAINER" }] };
  assert.equal(startReason(rule, facts), "label");
  assert.equal(startReason(rule, { ...facts, labels: [] }), "auto");
});

test("a routine's trigger block parses back to the request it rendered", () => {
  const render = (data: Record<string, string>) => triggerTemplate.replace(/\{\{ (\w+) \}\}/g, (_, key: string) => data[key] ?? "");
  const objective = `${render({ subject: "issue", key: "github:acme/api#12", stage: "in_progress", attempt: "3", reason: "label" })}\n\nBuild this issue.\n\ntilde_ontology.stage_request.created {"key":"x"}`;
  assert.deepEqual(parseTrigger(objective), { subject: "issue", key: "github:acme/api#12", stage: "in_progress", attempt: 3, reason: "label" });
  // A person's message, or a block naming no stage, is no trigger.
  assert.equal(parseTrigger("Why did this fail?"), undefined);
  assert.equal(parseTrigger(render({ subject: "issue", key: "k", stage: "done", attempt: "0", reason: "auto" })), undefined);
  assert.equal(parseTrigger(render({ subject: "thread", key: "k", stage: "triage", attempt: "0", reason: "auto" })), undefined);
});
