/**
 * The agent's own tool, written as an ordinary OpenAI Agents function tool.
 */
import { tool } from "@openai/agents";
import { trace } from "@opentelemetry/api";
import { defineTools } from "@trytilde/sdk";
import { z } from "zod";

const rollDice = tool({
  name: "roll_dice",
  description: "Roll dice and add them up.",
  parameters: z.object({
    count: z.number().int().min(1).max(10).describe("How many dice"),
    sides: z.number().int().min(2).max(100).describe("Sides per die"),
  }),
  execute: async ({ count, sides }) =>
    // OpenTelemetry: a span of your own inside a tool, with the result as attributes.
    trace.getTracer("hello-openai-agents").startActiveSpan("roll_dice", (span) => {
      const rolls = Array.from({ length: count }, () => 1 + Math.floor(Math.random() * sides));
      const total = rolls.reduce((sum, roll) => sum + roll, 0);
      span.setAttributes({ "dice.count": count, "dice.sides": sides, "dice.total": total });
      span.end();
      return { rolls, total };
    }),
});

// Bundled tool: `defineTools` publishes it to Tilde, so each call is recorded with its summary.
// Function tools carry no metadata of their own, so the summary is given here. Exported from
// `src/index.ts`, `tilde deploy` lists it on the agent's Tools tab.
export const bundledTools = defineTools([rollDice], {
  roll_dice: { summary: "Rolled dice" },
});
