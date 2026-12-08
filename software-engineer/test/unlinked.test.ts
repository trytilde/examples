// What Ash reads for someone Tilde cannot name a person for (an unlinked chat account): the agent
// on its own in a conversation no routine started. Progress stays readable; incidents and the
// conversation an issue was filed from are left out (policies.ts `unlinked-*`, reads.ts
// `unlinked`). A person, or Ash acting for one, and a stage's run read everything.
import assert from "node:assert/strict";
import { test } from "node:test";
import { findIssues, getIssueSpec, listBoardSpec } from "../ontologies/factory/reads.ts";

type Principal = { sub: string; act: string[]; attrs: Record<string, string> };
const unlinked: Principal = { sub: "agent:ash", act: [], attrs: { thread: "t1" } };
const callers: Record<string, Principal> = {
  person: { sub: "user:p1", act: ["agent:ash"], attrs: { thread: "t1" } },
  stage: { sub: "agent:triager", act: [], attrs: { thread: "t2", routine: "r1" } },
};

const card = { id: "github:acme/shop#5", kind: "issue" };
const incident = { id: "sentry:123", kind: "incident" };

/** A lake answering each query by the table it reads; the SQL it was asked. */
function context(principal: Principal, rows: { board?: object[] } = {}) {
  const asked: string[] = [];
  const lake = {
    query: async (sql: string) => {
      asked.push(sql);
      if (sql.includes("board_rows")) return rows.board ?? [];
      if (sql.includes('FROM "Issue"')) return [{ description: "Checkout fails", plan: null, reason: null, duplicateOf: null, monitoringUntil: null, native: "n1" }];
      if (sql.includes('FROM "Incident"')) return [{ id: "sentry:9", title: "TypeError for customer bob@example.com", detail: "stack", issue: null }];
      if (sql.includes('FROM "ConversationLine"')) return [{ speaker: "person", name: "Bob", text: "my card was declined", at: "2026-11-26T00:00:00Z" }];
      return [];
    },
  };
  return { ctx: { principal, lake } as never, asked };
}

test("an unlinked chat account reads progress without incidents or filing conversations", async () => {
  const issue = getIssueSpec.handler as (a: { input: { id: string }; ctx: never }) => Promise<{ incidents: unknown[]; conversation: unknown[] } | null>;
  const read = await issue({ input: { id: card.id }, ...context(unlinked, { board: [card] }) });
  assert.ok(read, "the issue itself is progress");
  assert.deepEqual([read.incidents, read.conversation], [[], []]);
  assert.equal(await issue({ input: { id: incident.id }, ...context(unlinked, { board: [incident] }) }), null, "an incident is not");

  for (const [who, principal] of Object.entries(callers)) {
    const full = await issue({ input: { id: card.id }, ...context(principal, { board: [card] }) });
    assert.equal(full?.incidents.length, 1, who);
    assert.equal(full?.conversation.length, 1, who);
    assert.notEqual(await issue({ input: { id: incident.id }, ...context(principal, { board: [incident] }) }), null, who);
  }

  const board = listBoardSpec.handler as (a: { input: { limit: number }; ctx: never }) => Promise<unknown>;
  const search = (findIssues as unknown as { handler: (a: { input: object; ctx: never }) => Promise<unknown> }).handler;
  for (const run of [(c: never) => board({ input: { limit: 10 }, ctx: c }), (c: never) => search({ input: { text: "checkout", limit: 5 }, ctx: c })]) {
    const restricted = context(unlinked);
    await run(restricted.ctx);
    assert.match(restricted.asked[0]!, /kind = 'issue'/);
    const open = context(callers.person!);
    await run(open.ctx);
    assert.doesNotMatch(open.asked[0]!, /kind = 'issue'/);
  }
});
