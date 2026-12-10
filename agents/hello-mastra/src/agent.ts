/**
 * The Mastra agent, written the way Mastra's docs show, and `respond`, which runs it for one
 * Tilde invocation. `@trytilde/sdk-mastra-node` adds what belongs to the invocation: the tools,
 * the skills assigned in Tilde, the stop signal and messages sent while the agent works.
 */
import { fileURLToPath } from "node:url";
import { createOpenAI } from "@ai-sdk/openai";
import { Agent } from "@mastra/core/agent";
import { SpanStatusCode, trace } from "@opentelemetry/api";
import type { AgentRunContext } from "@trytilde/agent";
import { inference } from "@trytilde/sdk";
import { convertToMastraMessages, tildeMastra, tildeMastraSkills } from "@trytilde/sdk-mastra-node";
import { bundledTools } from "./tools.ts";

/** The model, named once: `defineAgent` in `index.ts` declares the same ID. */
export const MODEL = "openai/gpt-5-mini";

// Tilde inference: no provider key. `inference("default")` sends each model call through the
// invocation that is running, on the agent's `default` alias (Tilde's managed inference).
const openai = createOpenAI(inference("default"));

const mastraAgent = new Agent({
  id: "hello-mastra",
  name: "Hello Mastra",
  // Empty on purpose: the instructions are Tilde prompts, passed with each call in `respond`.
  instructions: "",
  model: openai.chat(MODEL),
  // Local skill: the `skills/` folder ships with the deployment. Tilde-hosted skills: the wrapper
  // adds the skills assigned to the agent in Tilde on each invocation, with no redeploy.
  skills: tildeMastraSkills([fileURLToPath(new URL("../skills", import.meta.url))]),
});

/** One invocation. The model replies with the channel's tools; its own text is private. */
export async function respond(ctx: AgentRunContext): Promise<void> {
  // OpenTelemetry: Tilde exports the agent's traces and logs with no setup. This adds one span.
  await trace.getTracer("hello-mastra").startActiveSpan("respond", async (span) => {
    try {
      // Tilde prompts: `prompts/instructions.md` and `prompts/today.md`. Rendering through
      // `ctx.prompts` records each prompt's version on the run.
      const instructions = [
        ctx.prompts.instructions.render(),
        ctx.prompts.today.render({ date: new Date().toISOString().slice(0, 10) }),
      ].join("\n\n");
      const history = await ctx.message.history();
      const messages = await convertToMastraMessages({ messages: history.items, context: ctx });
      await mastraAgent.generate(messages, {
        // The channel's tools, the Tilde-hosted tools (search, sandbox) and the bundled tools.
        ...(await tildeMastra(ctx, { bundled: bundledTools })),
        instructions,
        maxSteps: 8,
      });
    } catch (error) {
      span.recordException(error as Error);
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw error;
    } finally {
      span.end();
    }
  });
}
