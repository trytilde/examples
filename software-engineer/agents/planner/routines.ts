import type { Routine } from "@trytilde/iac";
import { stageRoutine } from "../../lib/agent/config.ts";

export const routines: Routine[] = [stageRoutine("planning", "Plan", "Plan this issue and end with the plan, a question, or the reason it goes back to triage.")];
