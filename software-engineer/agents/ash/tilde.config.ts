/**
 * Ash in Tilde's registry: the factory's one chat agent. People talk to it in its own Tilde chat
 * (the board's "Ask Ash") and, when the team connected Slack or Google Chat, there. It files issues and answers
 * questions about the factory; it starts no work itself.
 *
 * Its only tools are the ontology's, so what it may read and do for someone is the ontology's
 * policies (ontologies/factory/policies.ts): a signed-in person, or a Slack or Google Chat account
 * the person linked to their Tilde account (a code they make in Tilde and send to Ash, which Ash
 * redeems with `user.link_identity`), is the call's subject with Ash acting for them, so it has their access; anyone else
 * gets Ash's own, deliberately narrow, permissions.
 */
import { type AgentSpec, defineAgent } from "@trytilde/iac";
import { chatChannel, managedInference } from "../../connections.ts";
import { capabilities, type Model, ontology } from "../../lib/agent/config.ts";

/** Its model (lib/agent/config.ts `Model`). */
export const model: Model = { id: "zai/glm-5.3", maxSteps: 40 };

export const agent: AgentSpec = defineAgent({
  key: "ash",
  name: "Ash",
  description: "Files issues for the software factory and answers questions about its work.",
  capabilities,
  concurrency: "queue",
  inference: { default: managedInference },
  // Anyone its chat delivers: the organization's signed-in people, and the people of the team's
  // Slack workspace or Google Chat.
  channels: [{ access: "public" }, ...(chatChannel ? [{ connection: chatChannel, access: "public" as const }] : [])],
  tools: [ontology("createIssue", "listThreads")],
  deploy: { target: "hosted" },
});
