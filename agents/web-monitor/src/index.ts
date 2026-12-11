import { defineAgent, serve } from "@trytilde/agent";
import type { Routine } from "@trytilde/iac";
import { firecrawl } from "@trytilde/iac/connections";

const web = firecrawl.ref("firecrawl", { type: "api" });

// One run per page a monitor reports as changed.
const pageChanged: Routine = {
  name: "Explain a page change",
  signal: { connection: web, type: "firecrawl.monitor.page.changed", filters: { "page.isMeaningful": ["true"] } },
  threadTitle: "Changed: {{ page.url }}",
  prompt: "The watched page {{ page.url }} changed (monitor {{ monitor.id }}, check {{ check.id }}). Read it and explain the change.",
};

// Cron is UTC. Mondays at 08:00.
const weeklyDigest: Routine = {
  name: "Weekly digest",
  cron: "0 8 * * 1",
  threadTitle: "Competitor digest",
  prompt: "Write this week's competitor digest from the monitors' checks of the last 7 days.",
};

export const agent = defineAgent({
  key: "web-monitor",
  name: "Web Monitor",
  description: "Watches competitor pages, explains each change and writes a weekly digest.",
  model: "anthropic/claude-sonnet-5.5",
  // Its own Tilde chat, open to the team. Without this the chat is private and nobody can test it.
  channels: [{ access: "public" }],
  maxSteps: 30,
  capabilities: { threadRead: true, toolsInvoke: "all" },
  concurrency: "queue",
  tools: [
    web.tools("scrape", "search", "monitor_create", "monitor_list", "monitor_get", "monitor_checks"),
  ],
  routines: [pageChanged, weeklyDigest],
});
export const handler = serve(agent);
