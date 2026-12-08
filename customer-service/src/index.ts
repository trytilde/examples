/**
 * A customer service agent in one file: what Tilde's registry holds for it and how it runs. The
 * folder is the agent: `prompts/instructions.md` is its system prompt and `skills/` its skills.
 *
 * It answers support questions from its knowledge and hands the conversation to a person when it
 * is not sure. Its knowledge is two things:
 *
 * - `skills/`: the policies that ship with the code (refunds, how to answer, when to escalate).
 * - A Tilde wiki, when one is linked to the agent in Tilde: your help articles, which it searches
 *   and reads with the wiki tools it is then given. Nothing here declares the wiki; with none
 *   linked the agent answers from its skills alone.
 *
 * It needs no connection to run: it answers in its own Tilde chat.
 */
import { defineAgent, serve, tool } from "@trytilde/agent";
import { type ConnectionRef } from "@trytilde/iac";
import { z } from "zod";

/**
 * Where customers also write to it, beside its own Tilde chat: a channel connection made in
 * Tilde, such as `slack.ref("support")` or `whatsapp.ref("support")` (both from `@trytilde/iac`).
 * Null: Tilde's chat only.
 */
const supportChannel: ConnectionRef | null = null;

/**
 * Handing over is code, not a sentence the model may or may not write: the conversation gets a
 * task marked blocked with what the person needs to know, which the team sees on the thread in
 * Tilde. The agent then tells the customer a person will follow up.
 */
const escalate = tool({
  name: "escalate",
  description:
    "Hand this conversation to a person on the support team. Call it when the knowledge base does not answer the question, when the customer asks for a person, or when the `escalate` skill says to. Then tell the customer a person will follow up.",
  summary: "Escalated to a person",
  input: z.object({
    reason: z.enum(["no_answer", "asked_for_person", "refund", "account_or_billing_change", "complaint", "safety_or_legal"]),
    summary: z.string().min(10).max(600).describe("What the customer needs, what you already told them and what you could not answer. No passwords or card numbers."),
    urgent: z.boolean().describe("True when the customer cannot use the product at all, was charged wrongly, or it is a safety or legal matter"),
  }),
  execute: async ({ reason, summary, urgent }, ctx) => {
    const task = await ctx.tasks.create({ title: `${urgent ? "Urgent: " : ""}Needs a person (${reason.replaceAll("_", " ")})` });
    await ctx.tasks.update({ id: task.id, status: "blocked", blockedReason: summary });
    return { escalated: true, task: task.id, tellTheCustomer: urgent ? "A person from the team will pick this up as a priority." : "A person from the team will follow up here." };
  },
});

export const agent = defineAgent({
  key: "customer-service",
  name: "Customer Service",
  description: "Answers support questions from your knowledge base and hands over to a person when unsure.",
  model: "anthropic/claude-sonnet-5.5",
  capabilities: { threadRead: true, workRead: true, workWrite: true, toolsInvoke: "all" },
  // A second message waits for the answer to the first.
  concurrency: "queue",
  // Anyone its channels deliver may talk to it.
  channels: [{ access: "public" }, ...(supportChannel ? [{ connection: supportChannel, access: "public" as const }] : [])],
  tools: [escalate],
});
export const handler = serve(agent);
