/**
 * Hello OpenAI Agents: an OpenAI Agents SDK agent hosted by Tilde, showing each Tilde primitive
 * once. This file is what Tilde's registry holds for the agent; `src/agent.ts` is how it runs.
 *
 * The folder is the agent: `prompts/instructions.md` is its system prompt, `prompts/today.md` a
 * prompt rendered on every run, and `skills/` its local skills, which ship with the deployment.
 * A skill group assigned to the agent in Tilde needs no code: it arrives on the next run.
 *
 * Connections are referenced, never created: `tilde deploy --dry-run` lists a missing one with a
 * link that creates it.
 */
import { defineAgent, serve } from "@trytilde/agent";
import { sandbox, type Routine } from "@trytilde/iac";
import { ALL, connection } from "@trytilde/iac/connections";
import { MODEL, respond } from "./agent.ts";

// `tilde deploy` reads the bundled tool from the entry's exports.
export { bundledTools } from "./tools.ts";

/** Tilde sandbox: one Linux machine per conversation, with Python. */
const workspace = sandbox({
  name: "hello-openai-agents",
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
  key: "hello-openai-agents",
  name: "Hello OpenAI Agents",
  description: "Says hello, rolls dice, searches the web and runs code, on the OpenAI Agents SDK.",
  // Tilde inference: a model ID and no `inference` connection.
  model: MODEL,
  // Its own Tilde chat, open to the team. Without this the chat is private and nobody can test it.
  channels: [{ access: "public" }],
  // A custom `run` gets no default capabilities, so they are named.
  capabilities: { threadRead: true, toolsInvoke: "all" },
  concurrency: "queue",
  // Tilde-hosted tools: every tool of the Parallel Search connection. Tilde runs them, so the
  // agent holds no credential.
  tools: [connection.ref("parallel-search/search").tools(ALL)],
  // Gives it the sandbox tools: exec, read_file, write_file and the rest.
  sandbox: workspace,
  routines: [morningHello],
  // The OpenAI Agents SDK runs in place of the default loop.
  run: (ctx) => respond(ctx),
});
export const handler = serve(agent);
