/**
 * A sales agent in one file: what Tilde's registry holds for it and how it runs. The folder is
 * the agent: `prompts/instructions.md` is its system prompt and `skills/` its skills.
 *
 * It qualifies an inbound lead: looks the person up in the CRM, researches the company on the
 * web, scores the fit with `scoreLead`, drafts a reply and logs the result on the contact.
 * It drafts and never sends: a person sends the reply.
 *
 * Connections are referenced, never created: `tilde deploy --dry-run` lists a missing one with a
 * link that creates it. Rename the references below to your own connections' names.
 */
import { SpanStatusCode, trace } from "@opentelemetry/api";
import { defineAgent, serve, tool } from "@trytilde/agent";
import type { Routine } from "@trytilde/iac";
import { hubspot, tavily } from "@trytilde/iac/connections";
import { z } from "zod";

/** OpenTelemetry: Tilde exports the agent's traces and logs with no setup. This names its own spans. */
const tracer = trace.getTracer("sales");

/**
 * The CRM: HubSpot's built-in tools, connected in Tilde as `hubspot/hubspot` (type `private_app`).
 * With the app's webhook set up, the connection also sends `hubspot.contact.created`.
 */
const crm = hubspot.ref("hubspot");
/** Web research, connected in Tilde as `tavily/tavily`. */
const web = tavily.ref("tavily");

/** Your ideal customer, as numbers. Change these to your own market. */
const fit = {
  employees: { min: 20, max: 2000 },
  industries: ["software", "fintech", "healthcare", "logistics"],
  seniorTitles: ["founder", "chief", "cto", "ceo", "coo", "vp", "head", "director"],
};

/**
 * The score is arithmetic, so it is code and not the model's guess: the same lead always gets
 * the same score, and the reasons say which rule gave each point.
 */
const scoreLead = tool({
  name: "scoreLead",
  description:
    "Score how well a lead fits the ideal customer, from what you found about them. Call it once you know the company's size and industry and the person's title; pass null for what you could not find.",
  summary: "Scored the lead",
  input: z.object({
    employees: z.number().int().positive().nullable().describe("Company headcount"),
    industry: z.string().nullable().describe("The company's industry, one or two words"),
    title: z.string().nullable().describe("The person's job title"),
    askedForDemo: z.boolean().describe("Whether their message asks for a demo, pricing or a call"),
    usesCompetitor: z.boolean().describe("Whether they say they use, or are leaving, a competing product"),
  }),
  execute: ({ employees, industry, title, askedForDemo, usesCompetitor }) =>
    // A span per score, so a trace shows what each lead got.
    tracer.startActiveSpan("scoreLead", (span) => {
      try {
        const reasons: string[] = [];
        let score = 0;
        const add = (points: number, reason: string) => {
          score += points;
          reasons.push(`+${points} ${reason}`);
        };
        if (employees !== null && employees >= fit.employees.min && employees <= fit.employees.max) add(30, `${employees} employees is in range`);
        if (industry && fit.industries.some((name) => industry.toLowerCase().includes(name))) add(20, `${industry} is a target industry`);
        if (title && fit.seniorTitles.some((word) => title.toLowerCase().includes(word))) add(20, `${title} can decide`);
        if (askedForDemo) add(20, "asked for a demo, pricing or a call");
        if (usesCompetitor) add(10, "uses a competing product");
        const unknown = [employees === null && "headcount", !industry && "industry", !title && "title"].filter(Boolean);
        const tier = score >= 70 ? "hot" : score >= 40 ? "warm" : "cold";
        span.setAttributes({ "lead.score": score, "lead.tier": tier });
        return { score, tier, reasons, unknown };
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
 * Both routines are created disabled: turn them on in Tilde (the agent's Routines tab) once the
 * agent's replies read the way you want. Add `enabled: true` here to have the deploy turn one on.
 */
const qualifyNewContact: Routine = {
  name: "Qualify new contact",
  signal: { connection: crm, type: "hubspot.contact.created" },
  threadTitle: "New contact {{ object_id }}",
  prompt:
    "A contact was created in HubSpot: ID {{ object_id }}. Read it with `get_record`. If it already has your qualification note, stop. Otherwise qualify it as a new lead and log the result on it. Send nothing.",
};

const followUp: Routine = {
  name: "Follow up",
  cron: "0 8 * * 1-5",
  threadTitle: "Follow-ups",
  prompt:
    "Find the contacts you qualified as hot or warm in the last 14 days that have had no reply or activity for 3 days. For each, read the `write-the-reply` skill and draft one short follow-up. List the drafts here, most promising first, and log each on its contact. Send nothing.",
};

export const agent = defineAgent({
  key: "sales",
  name: "Sales",
  description: "Qualifies inbound leads, drafts the reply and logs both in the CRM.",
  model: "anthropic/claude-sonnet-5.5",
  // Its own Tilde chat, open to the team. Without this the chat is private and nobody can test it.
  channels: [{ access: "public" }],
  maxSteps: 30,
  capabilities: { threadRead: true, toolsInvoke: "all" },
  concurrency: "queue",
  tools: [
    scoreLead,
    // Built-in HubSpot tools. TypeScript checks the names: a typo does not compile.
    crm.tools("search_records", "get_record", "create_record", "update_record", "add_note", "list_owners"),
    web.tools("search", "extract"),
  ],
  routines: [qualifyNewContact, followUp],
});
export const handler = serve(agent);
