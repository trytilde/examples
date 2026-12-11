import { defineAgent, serve } from "@trytilde/agent";
import type { Routine } from "@trytilde/iac";
import { googleCalendar, tavily } from "@trytilde/iac/connections";

const calendar = googleCalendar.ref("calendar");
const web = tavily.ref("tavily");

// Cron is UTC. 06:30 UTC on weekdays.
const morningBrief: Routine = {
  name: "Morning brief",
  cron: "30 6 * * 1-5",
  threadTitle: "Meeting briefs",
  prompt: "Write today's meeting briefs.",
};

export const agent = defineAgent({
  key: "meeting-prep",
  name: "Meeting Prep",
  description: "Researches the people you meet today and writes one brief per meeting.",
  model: "anthropic/claude-sonnet-5.5",
  // Its own Tilde chat, open to the team. Without this the chat is private and nobody can test it.
  channels: [{ access: "public" }],
  maxSteps: 40,
  capabilities: { threadRead: true, toolsInvoke: "all" },
  concurrency: "queue",
  tools: [
    // Read-only calendar tools: nothing that creates, changes or deletes an event.
    calendar.tools("google_calendar_get_current_datetime", "google_calendar_list_events"),
    web.tools("search", "extract"),
  ],
  routines: [morningBrief],
});
export const handler = serve(agent);
