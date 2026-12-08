import type { AgentContext, PromptDefinition } from "@trytilde/sdk";
import { convertToAiSdkMessages, tildeAiSdk } from "@trytilde/sdk-vercel-ai-node";
import { convertToModelMessages, type ModelMessage } from "ai";
import { parseTrigger, type Stage, type StageRequestData } from "../../ontologies/factory/lifecycle.ts";
import { stageRun as texts } from "../prompts.ts";
import type { Model } from "./config.ts";
import { modelLoop, prompt } from "./model.ts";
import { called, callOntology, factorySettings, OntologyUnavailable } from "./ontology.ts";

/** The prompts every stage agent's runs open with (lib/prompts.ts `stageRun`), exported by each beside its own. */
export const stagePrompts = {
  brief: prompt("brief", texts.brief),
  reply: prompt("reply", texts.reply),
  unsubmitted: prompt("unsubmitted", texts.unsubmitted),
};

/** What a stage's agent is: its key, model and instructions, the stage it works and the handlers that end its run. */
export type StageAgent = {
  key: string;
  model: Model;
  instructions: PromptDefinition;
  stage: Stage;
  /** The handlers one of which a run must end with, on an issue and (the Triager) on an incident. */
  submit: { issue: readonly string[]; incident?: readonly string[] };
};

type Ctx = Pick<AgentContext, "tools" | "toolSource" | "prompt" | "threadId">;

/**
 * A stage request names something the lake has just seen; the cell it lives in follows within
 * seconds. Retried with backoff for about half a minute.
 */
async function eventually<T>(run: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await run();
    } catch (error) {
      // A refusal is the ontology's answer, not lag: only "not found" is worth waiting for.
      if (error instanceof OntologyUnavailable || attempt === 4 || !/not.?found|no such|unknown key/i.test(String(error))) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
    }
  }
}

/**
 * Begin the run the trigger asks for: the ontology records this thread as the stage's run and
 * answers the brief, or refuses a stale request (the issue moved on, another thread began it).
 */
async function begin(ctx: Ctx, trigger: StageRequestData): Promise<Record<string, unknown>> {
  return trigger.subject === "incident"
    ? eventually(() => callOntology(ctx, "beginIncidentTriage", { attempt: trigger.attempt }, trigger.key))
    : eventually(() => callOntology(ctx, "beginStage", { stage: trigger.stage, attempt: trigger.attempt }, trigger.key));
}

const json = (value: unknown) => JSON.stringify(value ?? null, null, 2);

/**
 * The message a started run opens with: the brief `beginStage` answered and the settings of the
 * repository it names, read from the factory now (the Settings space changes them with no deploy).
 */
export async function briefing(ctx: Ctx, trigger: StageRequestData, brief: Record<string, unknown>, submit: readonly string[]): Promise<string> {
  const factory = await factorySettings(ctx);
  return ctx.prompt(stagePrompts.brief).render({
    factory: factory.name,
    thread: ctx.threadId,
    subject: trigger.subject,
    key: trigger.key,
    stage: trigger.stage,
    attempt: trigger.attempt,
    reason: trigger.reason,
    brief: json(brief),
    repository: json(factory.repositories.find((r) => r.fullName === brief.repository)),
    repositories: JSON.stringify(factory.repositories.map((r) => r.fullName)),
    submit: submit.join(" or "),
  });
}

/**
 * One invocation of a stage's agent.
 *
 * Started by a stage request (the objective opens with the routine's `<trigger>` block): the
 * request is checked against the agent's own stage and begun in the ontology before any model
 * call, so a stale or foreign request costs none. The model then works from the brief, and a run
 * that stops without submitting its result is asked once more to.
 *
 * Without a trigger a person wrote into the thread: the model gets what the thread works on and
 * answers, submitting again only if the person's reply changes the result.
 */
export function stageRun({ key, model, instructions, stage, submit }: StageAgent) {
  return async function respond(ctx: AgentContext): Promise<void> {
    const trigger = parseTrigger(ctx.objective ?? "");
    let ending: readonly string[] | undefined;
    let opening: string;

    if (trigger) {
      if (trigger.stage !== stage || (trigger.subject === "incident" && !submit.incident)) {
        await ctx.reason(`Not this agent's work: a ${trigger.stage} request for ${trigger.subject} ${trigger.key}.`);
        return;
      }
      let brief: Record<string, unknown>;
      try {
        brief = await begin(ctx, trigger);
      } catch (error) {
        await ctx.reason(`The request for ${trigger.key} is no longer current: ${error instanceof Error ? error.message : String(error)}`);
        return;
      }
      ending = trigger.subject === "incident" ? submit.incident! : submit.issue;
      opening = await briefing(ctx, trigger, brief, ending);
    } else {
      const { work } = await callOntology<{ work: Record<string, unknown> | null }>(ctx, "getThreadWork", {}).catch(() => ({ work: null }));
      opening = ctx.prompt(stagePrompts.reply).render({ factory: (await factorySettings(ctx)).name, thread: ctx.threadId, work: json(work), message: ctx.objective ?? "" });
    }

    const history = await ctx.message.history();
    const messages: ModelMessage[] = await convertToModelMessages(await convertToAiSdkMessages({ messages: history.items, context: ctx }));
    messages.push({ role: "user", content: opening });
    const loop = modelLoop(key, model, ctx.prompt(instructions).render());
    const tools = tildeAiSdk(ctx);
    const first = await loop.generate({ messages, ...tools });
    if (!trigger || !ending || called(first.steps, ending)) return;
    await loop.generate({
      messages: [...messages, ...first.response.messages, { role: "user", content: ctx.prompt(stagePrompts.unsubmitted).render({ key: trigger.key, submit: ending.join(" or ") }) }],
      ...tools,
    });
  };
}
