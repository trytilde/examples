/**
 * The agent's own tools, written the Claude Agent SDK's way with `tool()`.
 */
import { tool } from "@anthropic-ai/claude-agent-sdk";
import { trace } from "@opentelemetry/api";
import { defineTools } from "@trytilde/sdk";
import type { ClaudeAgentTool } from "@trytilde/sdk-claude-agent-node";
import { z } from "zod";

const rollDice = tool(
  "roll_dice",
  "Roll dice and return each roll and the total.",
  {
    count: z.number().int().min(1).max(10).describe("How many dice"),
    sides: z.number().int().min(2).max(100).describe("Sides on each die"),
  },
  async ({ count, sides }) => {
    const rolls = Array.from({ length: count }, () => 1 + Math.floor(Math.random() * sides));
    const total = rolls.reduce((sum, roll) => sum + roll, 0);
    // OpenTelemetry: a span of your own for the roll, with its total as an attribute.
    const span = trace.getTracer("hello-claude-agent-sdk").startSpan("roll_dice");
    span.setAttribute("dice.total", total);
    span.end();
    return { content: [{ type: "text", text: JSON.stringify({ rolls, total }) }] };
  },
);

// Bundled tool: `defineTools` publishes it to Tilde, so each call is recorded. The adapter
// serves it to Claude from the in-process `tilde` MCP server, as `mcp__tilde__roll_dice`.
// The cast: the adapter's tool type does not yet accept a tool with typed arguments.
export const bundled = defineTools([rollDice as ClaudeAgentTool], {
  roll_dice: { summary: "Rolled dice" },
});
