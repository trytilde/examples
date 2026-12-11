/**
 * Hello Mastra: a Mastra agent hosted by Tilde, showing each Tilde primitive once. This file is
 * what Tilde's registry holds for the agent; `agent.ts` is the Mastra agent and how it runs.
 *
 * The folder is the agent: `prompts/` holds its prompts and `skills/` its skills.
 *
 * Connections are referenced, never created: `tilde deploy --dry-run` lists a missing one with a
 * link that creates it.
 */
import { defineAgent, serve } from "@trytilde/agent";
import { sandbox, type Routine } from "@trytilde/iac";
import { ALL, connection } from "@trytilde/iac/connections";
import { MODEL, respond } from "./agent.ts";

// Bundled tool: exported so `tilde deploy` declares it and the Tools tab lists it before a run.
export { bundledTools } from "./tools.ts";

/**
 * Tilde sandbox: one Linux machine per conversation, with Python. It gives the agent the sandbox
 * tools (`exec`, `read_file`, `write_file` and the rest) with no code here.
 */
const workspace = sandbox({
  name: "hello-mastra",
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
  key: "hello-mastra",
  name: "Hello Mastra",
  description: "Says hello, rolls dice, searches the web and runs code. Built with Mastra.",
  // Tilde inference: a model ID and no `inference` connection is Tilde's managed inference.
  model: MODEL,
  // Its own Tilde chat, open to the team. Without this the chat is private and nobody can test it.
  channels: [{ access: "public" }],
  capabilities: { threadRead: true, toolsInvoke: "all" },
  concurrency: "queue",
  // Tilde-hosted tool: Tilde runs Parallel Search through the connection. The agent holds no key.
  tools: [connection.ref("parallel-search/search").tools(ALL)],
  sandbox: workspace,
  routines: [morningHello],
  // Mastra runs the turn in place of the default loop.
  run: (ctx) => respond(ctx),
});
export const handler = serve(agent);
