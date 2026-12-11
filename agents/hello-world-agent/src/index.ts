/**
 * The smallest Tilde agent: a model and a system prompt (`prompts/instructions.md`). It answers
 * in its own Tilde chat, which every agent has, and needs no connection.
 */
import { defineAgent, serve } from "@trytilde/agent";

export const agent = defineAgent({
  key: "hello-world-agent",
  name: "Hello World",
  description: "The smallest agent: answers in its own Tilde chat.",
  model: "anthropic/claude-sonnet-5.5",
  // Its own Tilde chat, open to the team. Without this the chat is private and nobody can test it.
  channels: [{ access: "public" }],
});
export const handler = serve(agent);
