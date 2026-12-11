/**
 * A CRM agent in one file: what Tilde's registry holds for it and how it runs. The folder is the
 * agent: `prompts/instructions.md` is its system prompt and `skills/` its skills.
 *
 * It keeps the CRM clean. Every weekday it logs yesterday's emails and meetings on the right
 * contacts, fills fields that are empty, and lists the deals that went quiet. It also answers
 * pipeline questions in chat. It never deletes a record and never overwrites a filled field.
 *
 * Connections are referenced, never created: `tilde deploy --dry-run` lists a missing one with a
 * link that creates it. Rename the references below to your own connections' names.
 */
import { SpanStatusCode, trace } from "@opentelemetry/api";
import { defineAgent, serve, tool } from "@trytilde/agent";
import type { Routine } from "@trytilde/iac";
import { googleCalendar, googleMail, hubspot } from "@trytilde/iac/connections";
import { z } from "zod";

/** OpenTelemetry: Tilde exports the agent's traces and logs with no setup. This names its own spans. */
const tracer = trace.getTracer("crm");

/**
 * The CRM: HubSpot's built-in tools, connected in Tilde as `hubspot/hubspot` (type `private_app`).
 * With the app's webhook set up, the connection also sends `hubspot.contact.created`.
 */
const crm = hubspot.ref("hubspot");
/** Where the conversations are: one person's mailbox and calendar. */
const mail = googleMail.ref("inbox");
const calendar = googleCalendar.ref("calendar");

/** When a deal counts as stale: days without activity, by how far along it is. Change these. */
const staleAfterDays = { early: 14, late: 7 };

/**
 * Stale is arithmetic, so it is code and not the model's guess: the same deal always gets the
 * same answer.
 */
const dealHealth = tool({
  name: "dealHealth",
  description:
    "Say whether an open deal is stale. Call it once per open deal with the dates you read from the CRM; pass null for a date the CRM does not have.",
  summary: "Checked a deal",
  input: z.object({
    today: z.string().describe("Today's date, YYYY-MM-DD"),
    lastActivity: z.string().nullable().describe("Date of the last email, meeting, call or note, YYYY-MM-DD"),
    closeDate: z.string().nullable().describe("The deal's expected close date, YYYY-MM-DD"),
    lateStage: z.boolean().describe("True when a proposal or contract is out"),
    hasNextStep: z.boolean().describe("True when the deal has a next step or an open task"),
  }),
  execute: ({ today, lastActivity, closeDate, lateStage, hasNextStep }) =>
    // A span per deal, so a trace shows which ones came out stale. -1: no activity is logged.
    tracer.startActiveSpan("dealHealth", (span) => {
      try {
        const days = (from: string) => Math.floor((Date.parse(today) - Date.parse(from)) / 86_400_000);
        const quietDays = lastActivity ? days(lastActivity) : null;
        const limit = lateStage ? staleAfterDays.late : staleAfterDays.early;
        const reasons: string[] = [];
        if (quietDays === null) reasons.push("no activity is logged");
        else if (quietDays > limit) reasons.push(`no activity for ${quietDays} days (limit ${limit})`);
        if (closeDate && days(closeDate) > 0) reasons.push(`close date passed ${days(closeDate)} days ago`);
        if (!hasNextStep) reasons.push("no next step");
        span.setAttributes({ "deal.stale": reasons.length > 0, "deal.quiet_days": quietDays ?? -1 });
        return { stale: reasons.length > 0, quietDays, reasons };
      } catch (error) {
        span.recordException(error as Error);
        span.setStatus({ code: SpanStatusCode.ERROR });
        throw error;
      } finally {
        span.end();
      }
    }),
});

/**
 * Cron is UTC: weekdays at 06:00.
 *
 * Created disabled: turn it on in Tilde, or add `enabled: true` here to have the deploy turn it on.
 */
const dailySweep: Routine = {
  name: "Daily hygiene sweep",
  cron: "0 6 * * 1-5",
  threadTitle: "CRM hygiene",
  prompt: "Run the daily sweep: log yesterday's emails and meetings, fill empty fields, and list the stale deals.",
};

/** A new contact gets its emails and meetings logged and its empty fields filled right away. */
const newContact: Routine = {
  name: "New contact",
  signal: { connection: crm, type: "hubspot.contact.created" },
  threadTitle: "New contact {{ object_id }}",
  prompt:
    "A contact was created in HubSpot: ID {{ object_id }}. Read it with `get_record`, find its emails and meetings of the last 30 days, log each one that has no note yet, and fill its empty fields. Change nothing else.",
};

export const agent = defineAgent({
  key: "crm",
  name: "CRM",
  description: "Keeps the CRM clean: logs emails and meetings, fills empty fields, flags stale deals.",
  model: "anthropic/claude-sonnet-5.5",
  // Its own Tilde chat, open to the team. Without this the chat is private and nobody can test it.
  channels: [{ access: "public" }],
  maxSteps: 60,
  capabilities: { threadRead: true, toolsInvoke: "all" },
  concurrency: "queue",
  tools: [
    dealHealth,
    // Built-in HubSpot tools, with no delete. TypeScript checks the names: a typo does not compile.
    crm.tools(
      "search_records",
      "get_record",
      "batch_read_records",
      "list_associations",
      "list_properties",
      "list_owners",
      "update_record",
      "add_note",
      "associate_records",
    ),
    // Reads only: no tool that sends, drafts, labels or changes an event.
    mail.tools("google_mail_fetch_emails", "google_mail_get_thread"),
    calendar.tools("google_calendar_get_current_datetime", "google_calendar_list_events"),
  ],
  routines: [dailySweep, newContact],
});
export const handler = serve(agent);
