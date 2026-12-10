/**
 * The LangChain side: a `createAgent` agent (LangGraph underneath) at module scope and
 * `respond`, which runs one invocation. The adapter (`tildeMiddleware`) adds what Tilde gives
 * each model call.
 */
import { ChatOpenAI } from "@langchain/openai";
import { SpanStatusCode, trace } from "@opentelemetry/api";
import type { AgentRunContext } from "@trytilde/agent";
import { inference } from "@trytilde/sdk";
import {
  convertToLangChainMessages,
  tildeLangChain,
  tildeMiddleware,
} from "@trytilde/sdk-langchain-node";
import { createAgent, createMiddleware } from "langchain";
import { z } from "zod";
import { bundledTools } from "./tools.ts";

export const MODEL = "openai/gpt-5-mini";

// Tilde inference: the client holds Tilde's URL and a placeholder key, never a provider key.
const { baseURL, apiKey, fetch } = inference("default");

// `createAgent` takes `systemPrompt` once, when it builds the graph. A system prompt that
// changes per run comes in as run context (`context` on `invoke`) and is set on each model call.
const instructions = createMiddleware({
  name: "instructions",
  contextSchema: z.object({ instructions: z.string() }),
  wrapModelCall: (request, handler) =>
    handler({
      ...request,
      systemMessage: request.systemMessage.concat(request.runtime.context.instructions),
    }),
});

const graph = createAgent({
  name: "hello-langchain",
  model: new ChatOpenAI({ apiKey, configuration: { baseURL, fetch }, model: MODEL }),
  middleware: [
    instructions,
    // Adds the channel's reply tools, the Tilde-hosted tools (Parallel Search, the sandbox),
    // the bundled tools, and skills. LangChain has no skill loader, so skills, local and
    // Tilde-hosted alike, arrive as `list_skills` and `read_skill` tools with a summary
    // appended to the system prompt.
    tildeMiddleware({ bundled: bundledTools }),
  ],
});

export async function respond(ctx: AgentRunContext): Promise<void> {
  // OpenTelemetry: one span of our own around the run. Tilde exports it with the rest.
  // LangChain emits no OpenTelemetry spans; Tilde records the model and tool calls itself.
  await trace.getTracer("hello-langchain").startActiveSpan("respond", async (span) => {
    try {
      // Tilde prompts: rendering through `ctx.prompts` records each prompt's version on the run.
      const system = [
        ctx.prompts.instructions.render(),
        ctx.prompts.today.render({ date: new Date().toISOString().slice(0, 10) }),
      ].join("\n\n");

      // Tilde owns the history: load it on each invocation and convert it for LangChain.
      const history = await ctx.message.history();
      const messages = await convertToLangChainMessages({ messages: history.items, context: ctx });

      await graph.invoke(
        { messages },
        {
          // Required: carries the invocation to `tildeMiddleware` and stops the run with it.
          ...tildeLangChain(ctx),
          context: { instructions: system },
          // A model round is four graph steps (the Tilde middleware's hooks before and after
          // the model, the model, its tool calls): at most eight rounds.
          recursionLimit: 32,
        },
      );
    } catch (error) {
      span.recordException(error as Error);
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw error;
    } finally {
      span.end();
    }
  });
}
