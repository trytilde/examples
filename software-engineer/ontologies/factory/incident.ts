// The Incident transactional view: one instance per incident (`incident:<source>:<id>`), a
// monitoring provider's report that something is wrong (sources/index.ts `monitors`: Sentry
// issues, CloudWatch alarms). An incident is not work by itself: triage finds the issue it
// belongs to, or files one in the tracker, and attaches the incident to it (`attachIncident`),
// or dismisses it as noise. Until then it shows on the board as its own row, in Intake and then
// Triage. The provider owns what the incident says; the factory owns what triage did with it.
import { z } from "zod";
import { action, object, sql, type Sql, transactionalView } from "@trytilde/ontology";
import { runStatuses } from "./lifecycle.ts";
import { raw, recomputedCellTable, t } from "./lib.ts";
import { monitors } from "./sources/index.ts";
import { incidentColumns, incidentNames } from "./sources/shapes.ts";

const union = (parts: Sql[], by: string) => parts.reduce((all, part) => sql`${all}
${raw(by)}
${part}`);

export const incidentRows = recomputedCellTable({
  name: "incident_rows",
  key: "incident_key",
  description: "Every monitoring provider's incidents as one table.",
  columns: incidentColumns,
  rows: ({ ref, filter }) => union(monitors.map((m) => sql`SELECT ${raw(incidentNames)} FROM ${ref(m)} WHERE ${filter("incident_key")}`), "UNION ALL"),
  touched: ({ changes }) => union(monitors.map((m) => sql`SELECT incident_key AS k FROM ${changes(m)} AS changed`), "UNION"),
});

export const Incident = object("Incident", {
  id: "incident",
  description: "Something a monitoring provider reports as wrong, with the issue triage attached it to.",
  key: "incidentKey",
  source: incidentRows,
  history: true,
  properties: {
    incidentKey: t.string().map(sql`incident_key`),
    source: t.enum("sentry", "cloudwatch").map(sql`source`),
    externalKey: t.string().map(sql`external_key`).describe("A Sentry short id or an alarm's name"),
    title: t.string().map(sql`title`),
    detail: t.string().optional().map(sql`detail`),
    url: t.string().optional().map(sql`url`),
    scope: t.string().map(sql`scope`),
    sourceRepository: t.string().optional().map(sql`repository`),
    severity: t.enum("P0", "P1", "P2", "P3").map(sql`severity`),
    sourceState: t.enum("firing", "unresolved", "resolved").map(sql`source_state`),
    events: t.int().optional().map(sql`events`),
    users: t.int().optional().map(sql`users`),
    firstSeen: t.timestamp().map(sql`first_seen`),
    lastSeen: t.timestamp().map(sql`last_seen`),
    // Triage, owned here. No status: the incident waits in Intake.
    status: t.enum("triaging", "attached", "dismissed").optional().owned(),
    issue: t.ref("Issue").optional().owned().describe("The issue the incident is worked under"),
    primary: t.bool().optional().owned().describe("The issue was filed for this incident, so the board shows the incident as its source"),
    note: t.string().optional().owned().describe("What triage concluded, in Markdown"),
    attempt: t.int().optional().owned(),
    startRequestedAttempt: t.int().optional().owned(),
    triageThread: t.string().optional().owned().describe("The Triager's Tilde thread on the incident"),
    triageAgent: t.string().optional().owned(),
    triageStatus: t.enum(...runStatuses).optional().owned(),
    triageActivity: t.string().optional().owned(),
    triagedAt: t.timestamp().optional().owned(),
  },
});

export const IncidentView = transactionalView("Incident", { key: "incident_key", tables: { incidents: incidentRows }, dependsOn: { objects: [Incident] } });

const triageEdits = [Incident.status, Incident.attempt, Incident.triageThread, Incident.triageAgent, Incident.triageStatus, Incident.triageActivity, Incident.triagedAt];
const now = () => new Date().toISOString();

const IncidentBrief = z.object({
  incident: z.string(),
  key: z.string(),
  source: z.string(),
  title: z.string(),
  detail: z.string().nullable(),
  url: z.string().nullable(),
  scope: z.string(),
  repository: z.string().nullable(),
  severity: z.string(),
  state: z.string(),
  events: z.number().nullable(),
  firstSeen: z.string(),
  lastSeen: z.string(),
});

export const beginIncidentTriage = action("beginIncidentTriage", {
  description: "Begin triaging the incident, as the Triager a stage request started: records your thread and answers the incident's brief. Refused when the request is stale: end your run then.",
  view: IncidentView,
  kind: "txWrite",
  input: z.object({ attempt: z.number().int().min(0) }),
  output: IncidentBrief,
  reads: [Incident],
  edits: triageEdits,
  handler: ({ input, view, ctx }) => {
    const incident = view.get(Incident, view.key)!;
    const thread = ctx.principal.attrs.thread;
    if (!thread) return ctx.fail("beginIncidentTriage is called from an agent's thread");
    const again = incident.status === "triaging" && incident.triageThread === thread;
    ctx.require(again || !incident.status, `the incident is already ${incident.status}`);
    ctx.require((incident.attempt ?? 0) === input.attempt, `attempt ${input.attempt} is not the incident's current one`);
    if (!again) ctx.update(Incident, view.key, { status: "triaging", triageThread: thread, triageAgent: ctx.principal.act[0] ?? ctx.principal.sub, triageStatus: "running", triageActivity: null });
    return {
      incident: incident.incidentKey,
      key: incident.externalKey,
      source: incident.source,
      title: incident.title,
      detail: incident.detail,
      url: incident.url,
      scope: incident.scope,
      repository: incident.sourceRepository,
      severity: incident.severity,
      state: incident.sourceState,
      events: incident.events,
      firstSeen: incident.firstSeen,
      lastSeen: incident.lastSeen,
    };
  },
});

export const reportIncidentProgress = action("reportIncidentProgress", {
  description: "Say what your triage of the incident is doing, in a line the board shows.",
  view: IncidentView,
  kind: "txWrite",
  input: z.object({ activity: z.string().min(1).max(200), status: z.enum(["running", "needs_you", "blocked"]).default("running") }),
  output: z.null(),
  reads: [Incident],
  edits: [Incident.triageActivity, Incident.triageStatus],
  handler: ({ input, view, ctx }) => {
    const incident = view.get(Incident, view.key)!;
    ctx.require(incident.status === "triaging" && incident.triageThread === ctx.principal.attrs.thread, "this thread is not triaging the incident");
    ctx.update(Incident, view.key, { triageActivity: input.activity, triageStatus: input.status });
    return null;
  },
});

const Note = z.string().min(20).max(20_000);

export const attachIncident = action("attachIncident", {
  description:
    "End an incident's triage by attaching it to the issue it is worked under (`issue`, the issue's key: `linear:ENG-12`, `github:owner/repo#5`, `tilde:FAC-3`; an issue you just filed in the tracker has its key before the factory has seen it). `primary` when you filed the issue for this incident. `note` is what you found, in Markdown.",
  view: IncidentView,
  kind: "txWrite",
  input: z.object({ issue: z.string().regex(/^(github|linear|tilde):.+$/), primary: z.boolean().default(false), note: Note }),
  output: z.null(),
  reads: [Incident],
  edits: [...triageEdits, Incident.issue, Incident.primary, Incident.note],
  handler: ({ input, view, ctx }) => {
    ctx.update(Incident, view.key, { status: "attached", issue: input.issue, primary: input.primary, note: input.note, triageStatus: "done", triageActivity: null, triagedAt: now() });
    return null;
  },
});

export const dismissIncident = action("dismissIncident", {
  description: "End an incident's triage without an issue: noise, expected, or already fixed. `note` says why, with the evidence.",
  view: IncidentView,
  kind: "txWrite",
  input: z.object({ note: Note }),
  output: z.null(),
  reads: [Incident],
  edits: [...triageEdits, Incident.issue, Incident.primary, Incident.note],
  handler: ({ input, view, ctx }) => {
    ctx.update(Incident, view.key, { status: "dismissed", issue: null, primary: null, note: input.note, triageStatus: "done", triageActivity: null, triagedAt: now() });
    return null;
  },
});

export const startIncidentTriage = action("startIncidentTriage", {
  description: "Start the Triager on the incident now, whatever the triage stage's start rule says; an attached or dismissed incident is triaged again.",
  view: IncidentView,
  kind: "txWrite",
  input: z.object({}),
  output: z.object({ attempt: z.number().int() }),
  reads: [Incident],
  edits: [...triageEdits, Incident.startRequestedAttempt, Incident.issue, Incident.primary],
  handler: ({ view, ctx }) => {
    const incident = view.get(Incident, view.key)!;
    // An incident still waiting keeps its attempt: Start only lifts the rule.
    const attempt = incident.status ? (incident.attempt ?? 0) + 1 : (incident.attempt ?? 0);
    ctx.update(Incident, view.key, { status: null, issue: null, primary: null, attempt, startRequestedAttempt: attempt, triageThread: null, triageStatus: null, triageActivity: null });
    return { attempt };
  },
});

export const incidentAgentActions = [beginIncidentTriage, reportIncidentProgress, attachIncident, dismissIncident];
export const incidentActions = [...incidentAgentActions, startIncidentTriage];
