/**
 * The Claude Agent SDK run for one invocation. The SDK has no agent object: each run is one
 * `query` with its options, which the adapter's `tildeQuery` wraps.
 */
import type { AgentRunContext } from "@trytilde/agent";
import { SpanStatusCode, trace } from "@opentelemetry/api";
import { convertToClaudeAgentPrompt, tildeQuery } from "@trytilde/sdk-claude-agent-node";
import { bundled } from "./tools.ts";

/** One model ID for the registry (`defineAgent`) and the run. */
export const MODEL = "anthropic/claude-sonnet-5.5";

const tracer = trace.getTracer("hello-claude-agent-sdk");

export async function respond(ctx: AgentRunContext): Promise<void> {
  // OpenTelemetry: a span of your own around the run. Tilde exports it with the agent's traces.
  await tracer.startActiveSpan("respond", async (span) => {
    try {
      // The SDK takes a prompt, not a message list: the adapter renders the thread as one.
      const history = await ctx.message.history();
      const prompt = await convertToClaudeAgentPrompt({ messages: history.items, context: ctx });

      // Tilde prompts: `prompts/instructions.md` and `prompts/today.md`, rendered for this run.
      // Rendering through `ctx.prompts` records each prompt's version on the run.
      const systemPrompt = [
        ctx.prompts.instructions.render(),
        ctx.prompts.today.render({ date: new Date().toISOString().slice(0, 10) }),
      ].join("\n\n");

      for await (const message of tildeQuery(ctx, {
        prompt,
        // Tilde inference: the agent's `default` alias. The adapter sends Claude Code's model
        // calls through it, so there is no Anthropic key here.
        inference: "default",
        bundled,
        // Claude Code's own tools (Bash, Read, Write, ...) stay off, which is the adapter's
        // default. The Tilde-hosted tools, the sandbox tools and the skill tools
        // (`list_skills`, `read_skill`, for local and Tilde-hosted skills alike) arrive from
        // the same `tilde` MCP server as the bundled tool.
        options: { model: MODEL, systemPrompt, maxTurns: 8 },
      })) {
        // Model text is private. The agent replies with the channel's `sendMessage` tool.
        if (message.type === "result") span.setAttribute("claude.turns", message.num_turns);
      }
    } catch (error) {
      span.recordException(error as Error);
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw error;
    } finally {
      span.end();
    }
  });
}
