/**
 * The Vercel AI SDK side: the model at module scope and `respond`, which runs one invocation
 * with `generateText`. The adapter (`prepareTildeCall`) adds what Tilde gives the call.
 */
import { createOpenAI } from "@ai-sdk/openai";
import { SpanStatusCode, trace } from "@opentelemetry/api";
import type { AgentRunContext } from "@trytilde/agent";
import { inference } from "@trytilde/sdk";
import { convertToAiSdkMessages, prepareTildeCall } from "@trytilde/sdk-vercel-ai-node";
import { convertToModelMessages, generateText, stepCountIs } from "ai";
import { bundledTools } from "./tools.ts";

export const MODEL = "openai/gpt-5-mini";

// Tilde inference: the client holds Tilde's URL and a placeholder key, never a provider key.
const model = createOpenAI(inference("default")).chat(MODEL);

export async function respond(ctx: AgentRunContext): Promise<void> {
  // OpenTelemetry: one span of our own around the run. Tilde exports it with the rest.
  await trace.getTracer("hello-vercel-ai").startActiveSpan("respond", async (span) => {
    try {
      // Tilde prompts: rendering through `ctx.prompts` records each prompt's version on the run.
      // A `ToolLoopAgent` takes instructions once, when it is built, so a system prompt that
      // changes per run goes to `generateText` as `system`.
      const system = [
        ctx.prompts.instructions.render(),
        ctx.prompts.today.render({ date: new Date().toISOString().slice(0, 10) }),
      ].join("\n\n");

      // Tilde owns the history: load it on each invocation and convert it for the AI SDK.
      const history = await ctx.message.history();
      const messages = await convertToAiSdkMessages({ messages: history.items, context: ctx });

      await generateText({
        // Adds the channel's reply tools, the Tilde-hosted tools (Parallel Search, the sandbox),
        // the bundled tools, and skills. Skills, local and Tilde-hosted alike, arrive as
        // `list_skills` and `read_skill` tools with a summary appended to `system`.
        ...(await prepareTildeCall(
          ctx,
          { model, system, messages: await convertToModelMessages(messages) },
          { bundled: bundledTools },
        )),
        stopWhen: stepCountIs(8),
        abortSignal: ctx.signal,
        // OpenTelemetry: the AI SDK's own spans for model and tool calls.
        experimental_telemetry: { isEnabled: true, functionId: "hello-vercel-ai" },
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
