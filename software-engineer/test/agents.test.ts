// What a stage agent's code reads of the factory's settings when a run starts: the factory's name
// and the settings of the repository its brief names come from the ontology (`getFactory`) at that
// moment, so a repository saved in the Settings space reaches the next run with no deploy.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { AgentContext } from "@trytilde/sdk";
import { briefing } from "../lib/agent/stage.ts";

type Tool = { execute(input: unknown): Promise<unknown> };

/** An invocation whose ontology tool source answers `getFactory` with `factory` (or fails). */
function context(factory: unknown | Error) {
  const calls: string[] = [];
  const source: Record<string, Tool> = {
    getIssue: { execute: async () => null },
    getFactory: {
      execute: async () => {
        calls.push("getFactory");
        if (factory instanceof Error) throw factory;
        return factory;
      },
    },
  };
  const ctx = {
    threadId: "thr_1",
    tools: Object.fromEntries(Object.entries(source).map(([name, tool]) => [`factory-production.${name}`, tool])),
    toolSource: (name: string) => (name === "factory-production" ? source : {}),
    prompt: (definition: { render(variables: Record<string, string | number>): string }) => ({ render: (variables: Record<string, string | number>) => definition.render(variables) }),
  } as unknown as AgentContext;
  return { ctx, calls };
}

const trigger = { subject: "issue", key: "github:acme/api#7", stage: "planning", attempt: 1, reason: "auto" } as const;
const api = { fullName: "acme/api", defaultBranch: "main", install: ["pnpm install"], test: ["pnpm test"], lint: [], devServerCommand: "pnpm dev", devServerPort: 3000 };

test("a run's brief carries the settings of its issue's repository as the factory has them now", async () => {
  const { ctx, calls } = context({ name: "Acme", repositories: [api, { fullName: "acme/web", defaultBranch: "main" }] });
  const text = await briefing(ctx, trigger, { title: "Checkout fails", repository: "acme/api" }, ["submitPlan"]);
  assert.deepEqual(calls, ["getFactory"]);
  assert.match(text, /^You work in Acme's software factory\. Thread id: thr_1\./);
  assert.ok(text.includes(JSON.stringify(api, null, 2)), text);
  assert.ok(text.includes(`the factory's repositories are ["acme/api","acme/web"]`), text);
  assert.ok(text.includes(`End the run by calling submitPlan with { key: "github:acme/api#7"`), text);
});

test("a brief naming no repository the factory has says so, and an ontology that cannot answer leaves the defaults", async () => {
  const unknown = await briefing(context({ name: "Acme", repositories: [api] }).ctx, trigger, { repository: "acme/gone" }, ["submitPlan"]);
  assert.ok(unknown.includes("```json\nnull\n```"), unknown);
  const failed = await briefing(context(new Error("unavailable")).ctx, trigger, { repository: "acme/api" }, ["submitPlan"]);
  assert.match(failed, /^You work in Factory's software factory\./);
  assert.ok(failed.includes(`the factory's repositories are []`), failed);
});
