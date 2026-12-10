/**
 * A call analysis agent in one file: what Tilde's registry holds for it and how it runs. The
 * folder is the agent: `prompts/instructions.md` is its system prompt and `skills/` its skills.
 *
 * Every hour on weekdays it looks for calls that have a new transcript. For each it writes a
 * summary, the action items and the objections, logs them on the CRM contact and posts a short
 * version in a chat channel. It never emails a customer and never changes a deal.
 *
 * Connections are referenced, never created: `tilde deploy --dry-run` lists a missing one with a
 * link that creates it. Rename the references below to your own connections' names.
 */
import { defineAgent, serve } from "@trytilde/agent";
import type { Routine } from "@trytilde/iac";
import { granola, hubspot, slack } from "@trytilde/iac/connections";

/** The call recorder: Granola's hosted MCP server, connected in Tilde as `granola/calls`. */
const recorder = granola.ref("calls");
/** The CRM: HubSpot's hosted MCP server, connected in Tilde as `hubspot/hubspot`. */
const crm = hubspot.ref("hubspot");
/** The team chat, connected in Tilde as `slack/calls`. */
const chat = slack.ref("calls", { type: "slack_app" });

/** The channel it posts call summaries in. Change this to yours. */
const summaryChannel = "C0123456789";

/**
 * The recorder sends no signal, so the agent polls. Cron is UTC: on the hour, 08:00 to 18:00,
 * on weekdays.
 *
 * Created disabled: turn it on in Tilde, or add `enabled: true` here to have the deploy turn it on.
 */
const newCalls: Routine = {
  name: "Analyse new calls",
  cron: "0 8-18 * * 1-5",
  threadTitle: "Call analysis",
  prompt: `Analyse the calls of the last 24 hours that have a transcript and no call summary in the CRM yet. Post each summary in the chat channel ${summaryChannel}.`,
};

export const agent = defineAgent({
  key: "call-analysis",
  name: "Call Analysis",
  description: "Summarises each call: action items, objections, a CRM note and a chat post.",
  model: "anthropic/claude-sonnet-5.5",
  maxSteps: 50,
  capabilities: { threadRead: true, toolsInvoke: "all" },
  concurrency: "queue",
  tools: [
    // These tools come from MCP servers, so their names are checked by the deploy, not by TypeScript.
    recorder.untypedTools("list_meetings", "get_meetings", "get_meeting_transcript"),
    crm.untypedTools("search_crm_objects", "get_crm_objects", "manage_crm_objects"),
    chat.tools("slack_post_message"),
  ],
  routines: [newCalls],
});
export const handler = serve(agent);
