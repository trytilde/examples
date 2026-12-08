import type { Routine } from "@trytilde/iac";
import { stageRoutine } from "../../lib/agent/config.ts";

export const routines: Routine[] = [
  stageRoutine("monitoring", "Monitor", "This issue's change has merged. Record what you will watch and until when, or end at once if nothing observable can regress."),
  {
    name: "Monitoring sweep",
    cron: "7 * * * *",
    threadTitle: "Monitoring sweep {{ scheduled_at }}",
    prompt: "<sweep>\nscheduled_at: {{ scheduled_at }}\n</sweep>\n\nSettle every monitored issue whose window has passed.",
    enabled: true,
  },
];
