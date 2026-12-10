/**
 * The agent's own tools, written as ordinary Mastra tools.
 */
import { createTool } from "@mastra/core/tools";
import { trace } from "@opentelemetry/api";
import { defineTools } from "@trytilde/sdk";
import { z } from "zod";

/**
 * Bundled tool: it runs in the agent's code. `defineTools` publishes it to Tilde, so the agent's
 * Tools tab lists it and each call is recorded with the summary in `mcp._meta.tilde`.
 */
export const bundledTools = defineTools({
  roll_dice: createTool({
    id: "roll_dice",
    description: "Roll dice and add them up.",
    inputSchema: z.object({
      count: z.number().int().min(1).max(10).optional().describe("How many dice"),
      sides: z.number().int().min(2).max(100).optional().describe("Sides per die"),
    }),
    outputSchema: z.object({ rolls: z.array(z.number().int()), total: z.number().int() }),
    mcp: {
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
      _meta: { tilde: { summary: "Rolled dice" } },
    },
    execute: async ({ count = 1, sides = 6 }) => {
      const rolls = Array.from({ length: count }, () => 1 + Math.floor(Math.random() * sides));
      const total = rolls.reduce((sum, roll) => sum + roll, 0);
      // OpenTelemetry: the roll's total on the span that is active while the tool runs.
      trace.getActiveSpan()?.setAttribute("dice.total", total);
      return { rolls, total };
    },
  }),
});
