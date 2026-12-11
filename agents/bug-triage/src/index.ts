import { defineAgent, serve } from "@trytilde/agent";
import type { Routine } from "@trytilde/iac";
import { linear, slack } from "@trytilde/iac/connections";

const chat = slack.ref("bugs", { type: "slack_app" });
const tracker = linear.ref("linear");

/** The Slack channel people report bugs in. Change this to yours. */
const bugChannel = "C0123456789";

// Every message a person posts in the channel starts one run. Bot messages start none.
const triageReport: Routine = {
  name: "Triage a bug report",
  signal: { connection: chat, type: "slack.message.posted", filters: { "event.channel": [bugChannel] } },
  threadTitle: "Bug report in {{ event.channel }}",
  prompt: `A person posted in the bug channel {{ event.channel }}, message timestamp {{ event.ts }}:

<message>
{{ event.text }}
</message>

Triage it.`,
};

export const agent = defineAgent({
  key: "bug-triage",
  name: "Bug Triage",
  description: "Files bug reports from Slack as issues and replies with the link.",
  model: "anthropic/claude-sonnet-5.5",
  // Its own Tilde chat, open to the team. Without this the chat is private and nobody can test it.
  channels: [{ access: "public" }],
  maxSteps: 25,
  capabilities: { threadRead: true, toolsInvoke: "all" },
  concurrency: "queue",
  tools: [
    tracker.tools("search_issues", "list_teams", "list_issue_labels", "create_issue"),
    chat.tools("slack_reply_in_thread"),
  ],
  routines: [triageReport],
});
export const handler = serve(agent);
