import type { Routine } from "@trytilde/iac";
import { stageRoutine } from "../../lib/agent/config.ts";

export const routines: Routine[] = [stageRoutine("in_progress", "Build", "Build this issue's plan and end with the pull request, what blocks you, or the reason the plan goes back.")];
