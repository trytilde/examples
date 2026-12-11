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

/** The call recorder: Granola's built-in tools, connected in Tilde as `granola/calls` (type `api_key`). */
const recorder = granola.ref("calls", { type: "api_key" });
/** The CRM: HubSpot's built-in tools, connected in Tilde as `hubspot/hubspot` (type `private_app`). */
const crm = hubspot.ref("hubspot", { type: "private_app" });
/** The team chat, connected in Tilde as `slack/calls`. */
const chat = slack.ref("calls", { type: "slack_app" });

/** The channel it posts call summaries in. Change this to yours. */
const summaryChannel = "C0123456789";

/**
 * The agent polls, so it works on every Granola plan. Cron is UTC: on the hour, 08:00 to 18:00,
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
  // Its own Tilde chat, open to the team. Without this the chat is private and nobody can test it.
  channels: [{ access: "public" }],
  maxSteps: 50,
  capabilities: { threadRead: true, toolsInvoke: "all" },
  concurrency: "queue",
  tools: [
    // Built-in tools. TypeScript checks the names: a typo does not compile.
    // Reads only: notes and transcripts.
    recorder.tools("list_notes", "get_note", "get_transcript"),
    // Finds the contact and adds one note. No tool that creates, changes or deletes a record.
    crm.tools("search_records", "get_record", "add_note"),
    chat.tools("slack_post_message"),
  ],
  routines: [newCalls],
});
export const handler = serve(agent);
