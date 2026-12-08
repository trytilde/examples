import { createLambdaHandler } from "@trytilde/sdk";
import { agentFiles } from "../../../lib/agent/model.ts";
import { stagePrompts, stageRun } from "../../../lib/agent/stage.ts";
import { agent, model } from "../tilde.config.ts";

const files = agentFiles(import.meta.url, ["instructions"]);
// `tilde deploy` reads the prompts and the skills from these exports.
export const prompts = { ...files.prompts, ...stagePrompts };
export const skills = files.skills;

/** Hosted by Tilde: the gateway invokes the function with the wake and the invocation dials back. */
export const handler = createLambdaHandler({
  run: stageRun({ key: agent.key, model, instructions: prompts.instructions, stage: "triage", submit: { issue: ["submitTriage"], incident: ["attachIncident", "dismissIncident"] } }),
});
