/**
 * The OpenAI Agents SDK agent, and `respond`, which runs it for one invocation.
 */
import { Agent, OpenAIResponsesModel, run, setTracingDisabled } from "@openai/agents";
import { SpanStatusCode, trace } from "@opentelemetry/api";
import type { AgentRunContext } from "@trytilde/agent";
import { inference } from "@trytilde/sdk";
import { convertToOpenAIAgentsMessages, tildeOpenAIAgents } from "@trytilde/sdk-openai-agents-node";
import OpenAI from "openai";
import { bundledTools } from "./tools.ts";

/** One model ID for the registry (`defineAgent`) and for the model client below. */
export const MODEL = "openai/gpt-5-mini";

// The framework's own tracing sends prompts and tool data to OpenAI. Tilde collects
// OpenTelemetry itself, so it stays off.
setTracingDisabled(true);

// Tilde inference: `inference("default")` is Tilde's URL and a placeholder key. The process holds
// no provider key.
const openai = new OpenAI({ ...inference("default"), maxRetries: 0 });

/**
 * A plain agent at module scope. It has no instructions and no tools here: `respond` gives each
 * run a copy with both.
 */
const hello = new Agent({
  name: "hello-openai-agents",
  model: new OpenAIResponsesModel(openai, MODEL),
  modelSettings: { store: false },
});

/** Replies are channel tool calls. The model's closing text is private and sends nothing. */
export async function respond(ctx: AgentRunContext): Promise<void> {
  // OpenTelemetry: one span of your own around the run. Tilde exports it with the rest.
  await trace.getTracer("hello-openai-agents").startActiveSpan("respond", async (span) => {
    try {
      // Tilde prompts: `prompts/instructions.md` and `prompts/today.md`. Rendering through
      // `ctx.prompts` records each prompt's version on the run.
      const instructions = [
        ctx.prompts.instructions.render(),
        ctx.prompts.today.render({ date: new Date().toISOString().slice(0, 10) }),
      ].join("\n\n");

      // Tilde owns the history: load it and convert it to the framework's input items.
      const history = await ctx.message.history();
      const items = await convertToOpenAIAgentsMessages({ messages: history.items, context: ctx });

      // The adapter returns a copy of the agent with the channel's reply tools, the Tilde-hosted
      // tools (Parallel Search, the sandbox), the bundled tool, and skills as `list_skills` and
      // `read_skill`: the local skill in `skills/` and any skill group assigned in Tilde.
      const tilde = await tildeOpenAIAgents(ctx, hello.clone({ instructions }), {
        bundled: bundledTools,
      });
      await run(tilde.agent, items, { ...tilde.options, maxTurns: 8 });
    } catch (error) {
      span.recordException(error as Error);
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw error;
    } finally {
      span.end();
    }
  });
}
