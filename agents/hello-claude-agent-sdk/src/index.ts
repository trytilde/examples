/**
 * Hello Claude Agent SDK: one small agent that uses each Tilde primitive once. This file is what
 * Tilde's registry holds for it; `agent.ts` is the Claude Agent SDK run and `tools.ts` its own
 * tool. The folder is the agent: `prompts/` holds its prompts and `skills/` its local skill.
 *
 * Connections are referenced, never created: `tilde deploy --dry-run` lists a missing one with a
 * link that creates it.
 */
import { defineAgent, serve } from "@trytilde/agent";
import { sandbox, type Routine } from "@trytilde/iac";
import { ALL, connection } from "@trytilde/iac/connections";
import { MODEL, respond } from "./agent.ts";

// `tilde deploy` declares the bundled tool from this export.
export { bundled } from "./tools.ts";

/** Tilde sandbox: one Linux machine per conversation. Its tools reach the agent as Tilde tools. */
const workspace = sandbox({
  name: "hello-claude-agent-sdk",
  connection: connection.ref("tilde_sandbox/sandbox"),
  template: "debian-python",
  reuse: "thread",
  timings: { sleepAfterSeconds: 300, terminateAfterSeconds: 3600 },
});

/**
 * Scheduled routine. Cron is UTC: weekdays at 08:00.
 *
 * Created disabled: turn it on in Tilde, or add `enabled: true` here to have the deploy turn it on.
 */
const morningHello: Routine = {
  name: "Morning hello",
  cron: "0 8 * * 1-5",
  threadTitle: "Morning hello",
  prompt: "Say good morning and roll one die for the day's lucky number.",
};

export const agent = defineAgent({
  key: "hello-claude-agent-sdk",
  name: "Hello Claude Agent SDK",
  description: "A Claude Agent SDK agent that greets, rolls dice, searches the web and runs code.",
  // Tilde inference: a model ID and no `inference` connection is Tilde's managed inference.
  model: MODEL,
  // Its own Tilde chat, open to the team. Without this the chat is private and nobody can test it.
  channels: [{ access: "public" }],
  // A custom `run` gets no default capabilities, so they are named.
  capabilities: { threadRead: true, toolsInvoke: "all" },
  concurrency: "queue",
  // Tilde-hosted tools: every tool of the public Parallel Search connection. Tilde runs them;
  // the agent holds no credential.
  tools: [connection.ref("parallel-search/search").tools(ALL)],
  sandbox: workspace,
  routines: [morningHello],
  // The local skill in `skills/` ships with the deployment. A Tilde-hosted skill needs no code:
  // assign a skill group to the agent and it arrives the same way (see the README).
  run: (ctx) => respond(ctx),
});

export const handler = serve(agent);
