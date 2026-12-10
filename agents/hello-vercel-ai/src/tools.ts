/**
 * The agent's bundled tools: ordinary AI SDK tools that run in the agent's own code.
 */
import { trace } from "@opentelemetry/api";
import { defineTools } from "@trytilde/sdk";
import { tool } from "ai";
import { z } from "zod";

// Bundled tool: `defineTools` lets the adapter publish it to Tilde, so every call is recorded
// with the summary in `metadata.tilde`. Exported from `src/index.ts`, `tilde deploy` declares it.
export const bundledTools = defineTools({
  roll_dice: tool({
    description: "Roll dice and add them up.",
    inputSchema: z.object({
      count: z.number().int().min(1).max(10).optional().describe("How many dice. Default 1."),
      sides: z.number().int().min(2).max(100).optional().describe("Sides per die. Default 6."),
    }),
    outputSchema: z.object({ rolls: z.array(z.number().int()), total: z.number().int() }),
    metadata: { tilde: { summary: "Rolled dice" } },
    execute: async ({ count = 1, sides = 6 }) => {
      const rolls = Array.from({ length: count }, () => 1 + Math.floor(Math.random() * sides));
      const total = rolls.reduce((sum, roll) => sum + roll, 0);
      // OpenTelemetry: an attribute on the AI SDK's span for this tool call.
      trace.getActiveSpan()?.setAttribute("dice.total", total);
      return { rolls, total };
    },
  }),
});
