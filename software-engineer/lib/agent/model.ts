import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createAnthropic } from "@ai-sdk/anthropic";
import { definePrompt, defineSkills, inference, type PromptDefinition } from "@trytilde/sdk";
import { tildeCallOptions } from "@trytilde/sdk-vercel-ai-node";
import { stepCountIs, ToolLoopAgent } from "ai";
import { partials } from "../prompts.ts";
import type { Model } from "./config.ts";

/**
 * An agent's folder, from its entry module: the nearest directory above it holding `prompts/`.
 * The module runs from `agents/<key>/dist/...` when built with tsc and from `dist/index.mjs` in a
 * hosted bundle, where `prompts/` and `skills/` sit beside `dist/`.
 */
function agentFolder(moduleUrl: string): string {
  for (let dir = dirname(fileURLToPath(moduleUrl)); ; dir = dirname(dir)) {
    if (existsSync(join(dir, "prompts", "instructions.md"))) return dir;
    if (dirname(dir) === dir) throw new Error(`no prompts/instructions.md above ${moduleUrl}`);
  }
}

/** A prompt with the shared partials (lib/prompts.ts) it includes as `{{> name}}`. */
export const prompt = (name: string, template: string): PromptDefinition =>
  definePrompt(name, { template, sections: Object.fromEntries(Object.entries(partials).filter(([partial]) => template.includes(`{{> ${partial}}}`))) });

/**
 * An agent's declarations, from its folder: its prompts (`prompts/<name>.md`, by name) and its
 * skills (`skills/*`). `tilde deploy` reads both from the entry module's exports; the agent's
 * code renders the prompts through `ctx.prompt(...)`, which links each inference call to the
 * prompt versions it was made from.
 */
export function agentFiles<const N extends string>(moduleUrl: string, names: readonly N[]) {
  const folder = agentFolder(moduleUrl);
  const prompts = Object.fromEntries(names.map((name) => [name, prompt(name, readFileSync(join(folder, "prompts", `${name}.md`), "utf8"))])) as Record<N, PromptDefinition>;
  return { prompts, skills: defineSkills({ dir: join(folder, "skills") }) };
}

/**
 * One run's model loop: `instructions` (a rendered prompt) and the agent's model (its
 * tilde.config.ts `model`, a Vercel AI Gateway id) through the agent's Tilde inference connection
 * (alias `default`: Tilde's managed inference, which proxies the gateway's Anthropic-compatible
 * API), so the process holds no provider key.
 */
export function modelLoop(key: string, model: Model, instructions: string) {
  return new ToolLoopAgent({
    id: key,
    instructions,
    model: createAnthropic(inference("default"))(model.id),
    stopWhen: stepCountIs(model.maxSteps),
    // Managed inference sizes its credit hold from the output cap.
    maxOutputTokens: 16_000,
    experimental_telemetry: { isEnabled: true, functionId: key },
    ...tildeCallOptions,
  });
}
