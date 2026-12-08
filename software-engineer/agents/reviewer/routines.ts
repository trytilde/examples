import type { Routine } from "@trytilde/iac";
import { stageRoutine } from "../../lib/agent/config.ts";

export const routines: Routine[] = [stageRoutine("review", "Review", "Review this issue's pull request and end with your verdict.")];
