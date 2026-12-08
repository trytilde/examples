import { createLambdaHandler, type AgentContext } from "@trytilde/sdk";
import { convertToAiSdkMessages, tildeAiSdk } from "@trytilde/sdk-vercel-ai-node";
import { convertToModelMessages, type ModelMessage } from "ai";
import { agentFiles, modelLoop } from "../../../lib/agent/model.ts";
import { factorySettings } from "../../../lib/agent/ontology.ts";
import { agent, model } from "../tilde.config.ts";

// `tilde deploy` reads the prompts and the skills from these exports.
export const { prompts, skills } = agentFiles(import.meta.url, ["instructions", "conversation"]);

/** One turn of a conversation: Ash is only ever started by a person writing to it. */
async function respond(ctx: AgentContext): Promise<void> {
  const history = await ctx.message.history();
  const messages: ModelMessage[] = await convertToModelMessages(await convertToAiSdkMessages({ messages: history.items, context: ctx }));
  messages.push({ role: "user", content: ctx.prompt(prompts.conversation).render({ factory: (await factorySettings(ctx)).name, thread: ctx.threadId }) });
  await modelLoop(agent.key, model, ctx.prompt(prompts.instructions).render()).generate({ messages, ...tildeAiSdk(ctx) });
}

/** Hosted by Tilde: the gateway invokes the function with the wake and the invocation dials back. */
export const handler = createLambdaHandler({ run: respond });
