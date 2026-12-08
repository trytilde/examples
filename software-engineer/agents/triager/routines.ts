import type { Routine } from "@trytilde/iac";
import { stageRoutine } from "../../lib/agent/config.ts";

export const routines: Routine[] = [
  stageRoutine("triage", "Triage", "Triage this {{ subject }}: follow your instructions for an issue or for an incident, and end with its result."),
];
