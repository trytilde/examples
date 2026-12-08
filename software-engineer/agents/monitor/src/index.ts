import { createLambdaHandler, type AgentContext } from "@trytilde/sdk";
import { convertToAiSdkMessages, tildeAiSdk } from "@trytilde/sdk-vercel-ai-node";
import { convertToModelMessages, type ModelMessage } from "ai";
import { agentFiles, modelLoop } from "../../../lib/agent/model.ts";
import { factorySettings } from "../../../lib/agent/ontology.ts";
import { stagePrompts, stageRun } from "../../../lib/agent/stage.ts";
import { agent, model } from "../tilde.config.ts";

const files = agentFiles(import.meta.url, ["instructions", "sweep"]);
// `tilde deploy` reads the prompts and the skills from these exports.
export const prompts = { ...files.prompts, ...stagePrompts };
export const skills = files.skills;

const watch = stageRun({ key: agent.key, model, instructions: prompts.instructions, stage: "monitoring", submit: { issue: ["submitMonitoring", "watchUntil"] } });

/** The hourly sweep (routines.ts): its objective opens with `<sweep>`. It closes out every issue whose window has passed. */
async function sweep(ctx: AgentContext): Promise<void> {
  const history = await ctx.message.history();
  const messages: ModelMessage[] = await convertToModelMessages(await convertToAiSdkMessages({ messages: history.items, context: ctx }));
  messages.push({ role: "user", content: ctx.prompt(prompts.sweep).render({ factory: (await factorySettings(ctx)).name, thread: ctx.threadId }) });
  await modelLoop(agent.key, model, ctx.prompt(prompts.instructions).render()).generate({ messages, ...tildeAiSdk(ctx) });
}

/**
 * Hosted by Tilde. Two kinds of run: a merged change to start watching (a stage request, as for
 * every stage agent; it ends by recording the watch, or at once with a result) and the sweep.
 */
export const handler = createLambdaHandler({
  run: (ctx: AgentContext) => ((ctx.objective ?? "").startsWith("<sweep>") ? sweep(ctx) : watch(ctx)),
});
