/**
 * The agent's bundled tools: ordinary LangChain tools that run in the agent's own code.
 */
import { tool } from "@langchain/core/tools";
import { trace } from "@opentelemetry/api";
import { defineTools } from "@trytilde/sdk";
import { z } from "zod";

// Bundled tool: `defineTools` lets the adapter publish it to Tilde, so every call is recorded
// with the summary in `metadata.tilde`. Exported from `src/index.ts`, `tilde deploy` declares it.
export const bundledTools = defineTools([
  tool(
    async ({ count = 1, sides = 6 }) => {
      const rolls = Array.from({ length: count }, () => 1 + Math.floor(Math.random() * sides));
      const total = rolls.reduce((sum, roll) => sum + roll, 0);
      // OpenTelemetry: an attribute on the span that is active during this tool call.
      trace.getActiveSpan()?.setAttribute("dice.total", total);
      return { rolls, total };
    },
    {
      name: "roll_dice",
      description: "Roll dice and add them up.",
      schema: z.object({
        count: z.number().int().min(1).max(10).optional().describe("How many dice. Default 1."),
        sides: z.number().int().min(2).max(100).optional().describe("Sides per die. Default 6."),
      }),
      metadata: { tilde: { summary: "Rolled dice" } },
    },
  ),
]);
