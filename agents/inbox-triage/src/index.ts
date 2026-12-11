/**
 * An inbox triage agent in one file: what Tilde's registry holds for it and how it runs. The
 * folder is the agent: `prompts/instructions.md` is its system prompt.
 *
 * On a schedule it reads the unread mail of one inbox, labels each message and drafts a reply
 * where one is needed. It never sends, deletes or archives: a person sends the drafts.
 *
 * Connections are referenced, never created: `tilde deploy --dry-run` lists a missing one with a
 * link that creates it. Rename the reference below to your own connection's name.
 */
import { defineAgent, serve } from "@trytilde/agent";
import type { Routine } from "@trytilde/iac";
import { googleMail } from "@trytilde/iac/connections";

/** The mailbox, connected in Tilde as `google_mail/inbox`. */
const mail = googleMail.ref("inbox");

/**
 * Cron is UTC: on the hour, 07:00 to 17:00, on weekdays.
 *
 * Created disabled: turn it on in Tilde, or add `enabled: true` here to have the deploy turn it on.
 */
const triage: Routine = {
  name: "Triage the inbox",
  cron: "0 7-17 * * 1-5",
  threadTitle: "Inbox triage",
  prompt: "Triage the unread mail that has no triage label yet.",
};

export const agent = defineAgent({
  key: "inbox-triage",
  name: "Inbox Triage",
  description: "Labels unread email and drafts replies. A person sends.",
  model: "anthropic/claude-sonnet-5.5",
  // Its own Tilde chat, open to the team. Without this the chat is private and nobody can test it.
  channels: [{ access: "public" }],
  maxSteps: 40,
  capabilities: { threadRead: true, toolsInvoke: "all" },
  concurrency: "queue",
  tools: [
    // No tool that sends, replies or trashes.
    mail.tools(
      "google_mail_fetch_emails",
      "google_mail_get_thread",
      "google_mail_list_labels",
      "google_mail_create_label",
      "google_mail_modify_labels",
      "google_mail_create_draft",
    ),
  ],
  routines: [triage],
});
export const handler = serve(agent);
