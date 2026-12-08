// The Factory transactional view: one instance (`factory:factory`) holding what the factory
// keeps about itself, all of it data a team tunes while the factory runs, from the Settings space
// or through an agent's tools, with no deploy:
//
// - Factory: its name, the prefix of the issues made in Tilde, when it went live, how long the
//   Monitor watches a merged change, and which Linear teams it takes issues from.
// - Repository: each repository it works on, with what the agents need to work in it (the
//   commands that install, test and lint it, its dev server) and which Sentry projects and
//   CloudWatch alarms are its.
// - StageSettings: each stage's start rule (whether its agent starts by itself, who may start it
//   and the labels that start it).
// - TrackerMapping: how a tracker's labels, Linear's priorities and its workflow states read here.
//
// The rows of Factory, StageSettings and TrackerMapping come from reference data with their
// defaults (sources/reference.ts); what is saved over a default wins. Repositories are made here.
// And the issues made in Tilde itself, by a person on the board or by Ash in a chat: they have
// no tracker, so the ontology owns them whole.
import { z } from "zod";
import { action, object, sql, transactionalView } from "@trytilde/ontology";
import { issueTypes, severities, stages, states } from "./lifecycle.ts";
import { recomputedCellTable, t } from "./lib.ts";
import { FACTORY_KEY, factoryCurrent, stageDefaultsCurrent, trackerMappingsCurrent } from "./sources/reference.ts";

export const factoryRows = recomputedCellTable({
  name: "factory_rows",
  key: "factory_key",
  description: "The factory's own record.",
  columns: { factory_key: t.string() },
  rows: ({ ref, filter }) => sql`SELECT (payload->>'key') AS factory_key FROM ${ref(factoryCurrent)} WHERE ${filter("payload->>'key'")}`,
  touched: ({ changes }) => sql`SELECT (payload->>'key') AS k FROM ${changes(factoryCurrent)} AS changed`,
});

export const stageRuleRows = recomputedCellTable({
  name: "stage_rule_rows",
  key: "stage",
  partition: "factory_key",
  description: "Each stage's default start rule.",
  columns: { stage: t.string(), factory_key: t.string(), default_auto_start: t.bool(), default_who: t.string(), default_allowed: t.array(t.string()), default_trigger_labels: t.array(t.string()) },
  rows: ({ ref, filter }) =>
    sql`SELECT (payload->>'stage') AS stage, '${{ sql: FACTORY_KEY }}' AS factory_key, coalesce((payload->>'autoStart')::boolean, false) AS default_auto_start,
       coalesce(payload->>'who', 'anyone') AS default_who,
       ARRAY(SELECT lower(v) FROM jsonb_array_elements_text(coalesce(payload->'allowed', '[]'::jsonb)) AS v) AS default_allowed,
       ARRAY(SELECT lower(v) FROM jsonb_array_elements_text(coalesce(payload->'triggerLabels', '[]'::jsonb)) AS v) AS default_trigger_labels
FROM ${ref(stageDefaultsCurrent)} WHERE ${filter(`'${FACTORY_KEY}'`)}`,
  touched: ({ changes }) => sql`SELECT '${{ sql: FACTORY_KEY }}' AS k FROM ${changes(stageDefaultsCurrent)} AS changed`,
});

export const trackerMappingRows = recomputedCellTable({
  name: "tracker_mapping_rows",
  key: "mapping_key",
  partition: "factory_key",
  description: "Each tracker mapping's default.",
  columns: { mapping_key: t.string(), factory_key: t.string(), tracker: t.string(), kind: t.string(), value: t.string(), default_labels: t.array(t.string()), default_means: t.string().optional() },
  rows: ({ ref, filter }) =>
    sql`SELECT (payload->>'key') AS mapping_key, '${{ sql: FACTORY_KEY }}' AS factory_key, (payload->>'tracker') AS tracker, (payload->>'kind') AS kind, (payload->>'value') AS value,
       ARRAY(SELECT lower(v) FROM jsonb_array_elements_text(coalesce(payload->'labels', '[]'::jsonb)) AS v) AS default_labels, (payload->>'means') AS default_means
FROM ${ref(trackerMappingsCurrent)} WHERE ${filter(`'${FACTORY_KEY}'`)}`,
  touched: ({ changes }) => sql`SELECT '${{ sql: FACTORY_KEY }}' AS k FROM ${changes(trackerMappingsCurrent)} AS changed`,
});

export const Factory = object("Factory", {
  id: "factory",
  description: "The factory itself: its name, the prefix of the issues made in Tilde, when it went live, the Monitor's window and the Linear teams it takes.",
  key: "factoryKey",
  source: factoryRows,
  properties: {
    factoryKey: t.string().map(sql`factory_key`),
    /** Shown in the agents' prompts. */
    name: t.string().owned().default("Factory"),
    /** The key prefix of issues created in Tilde (the board's "+ Issue", Ash): `FAC-12`. */
    issuePrefix: t.string().owned().default("FAC"),
    /**
     * Issues and incidents created before this instant never start an agent by themselves, so
     * connecting a tracker does not set the factory loose on its backlog; a person can still start
     * any of them. Null: nothing starts by itself. Set to the moment the factory goes live.
     */
    autoStartFrom: t.timestamp().optional().owned(),
    /** How long the Monitor watches a merged change for a regression before the issue is done. */
    monitoringWindowHours: t.int().owned().default(24),
    /** Linear team keys whose issues the factory takes, lower case; empty: every team the connection sees. */
    linearTeams: t.array(t.string()).owned().default([]),
    /** How many issues were made in Tilde: the next one's number is one more. */
    issueCount: t.int().optional().owned(),
  },
});

export const StageSettings = object("StageSettings", {
  id: "stage_settings",
  description: "A stage's start rule: the default and what people or agents saved over it.",
  key: "stage",
  source: stageRuleRows,
  history: true,
  properties: {
    stage: t.string().map(sql`stage`),
    factory: t.ref("Factory").map(sql`factory_key`),
    defaultAutoStart: t.bool().map(sql`default_auto_start`),
    defaultWho: t.enum("anyone", "restricted").map(sql`default_who`),
    defaultAllowed: t.array(t.string()).map(sql`default_allowed`),
    defaultTriggerLabels: t.array(t.string()).map(sql`default_trigger_labels`),
    autoStart: t.bool().optional().owned(),
    who: t.enum("anyone", "restricted").optional().owned(),
    allowed: t.array(t.string()).optional().owned(),
    triggerLabels: t.array(t.string()).optional().owned(),
    updatedBy: t.string().optional().owned(),
    updatedAt: t.timestamp().optional().owned(),
  },
});

/**
 * How one tracker value reads in the factory (key `<tracker>:<kind>:<value>`). `type` and
 * `severity`: the tracker labels (lower case) that mean the factory's type or severity `value`;
 * an issue takes the first type, in lifecycle order, one of its labels names. `priority` and
 * `state` (Linear): what Linear's priority number or workflow state type `value` means here, a
 * severity or an issue state.
 */
export const TrackerMapping = object("TrackerMapping", {
  id: "tracker_mapping",
  description: "How a tracker's labels, priorities and workflow states read in the factory: the default and what was saved over it.",
  key: "mappingKey",
  source: trackerMappingRows,
  properties: {
    mappingKey: t.string().map(sql`mapping_key`),
    factory: t.ref("Factory").map(sql`factory_key`),
    tracker: t.enum("github", "linear").map(sql`tracker`),
    kind: t.enum("type", "severity", "priority", "state").map(sql`kind`),
    value: t.string().map(sql`value`),
    defaultLabels: t.array(t.string()).map(sql`default_labels`),
    defaultMeans: t.string().optional().map(sql`default_means`),
    labels: t.array(t.string()).optional().owned(),
    means: t.string().optional().owned(),
  },
});

/** Ontology-owned: a repository the factory works on, as the Settings space or an agent saved it. */
export const Repository = object("Repository", {
  id: "repository",
  description: "A repository the factory works on (`owner/name`), with how to work in it.",
  key: "repositoryId",
  properties: {
    repositoryId: t.string(),
    fullName: t.string().describe("`owner/name` at the git forge"),
    defaultBranch: t.string(),
    project: t.string().optional().describe("A product or team several repositories belong to; the board groups by it"),
    description: t.string().optional().describe("What the repository is, in a sentence, for agents choosing where an issue belongs"),
    install: t.array(t.string()).describe("Shell commands, from the repository's root, that install it in a sandbox"),
    test: t.array(t.string()),
    lint: t.array(t.string()),
    devServerCommand: t.string().optional().describe("How to run it locally to reproduce a bug or look at a change"),
    devServerPort: t.int().optional(),
    devServerReadyPath: t.string().optional(),
    sentryProjects: t.array(t.string()).describe("Sentry project slugs that are this repository's, lower case"),
    alarmPrefixes: t.array(t.string()).describe("CloudWatch alarm name prefixes that are this repository's"),
  },
});

/** Ontology-owned: an issue made in Tilde. The Issue view carries its lifecycle like any other's. */
export const NativeIssue = object("NativeIssue", {
  id: "native_issue",
  description: "An issue a person made on the board or Ash filed from a chat.",
  key: "nativeId",
  properties: {
    nativeId: t.string(),
    number: t.int(),
    /** The issue prefix it was made under and its number (`FAC-12`): renaming the prefix later keeps it. */
    key: t.string(),
    title: t.string(),
    description: t.string().optional(),
    type: t.enum(...issueTypes).optional(),
    severity: t.enum(...severities).optional(),
    repository: t.string().optional(),
    /** The principal that made it (`user:<id>`, or Ash's `agent:<id>`), and who it was for. */
    createdBy: t.string(),
    reporterName: t.string().optional(),
    /** `board`: a person made it there. `app`, `slack`: Ash filed it from a chat there. */
    channel: t.enum("board", "app", "slack"),
    /** Where the chat happened: a Slack channel, a space. */
    place: t.string().optional(),
    /** Ash's thread the issue was filed from. */
    chatThread: t.string().optional(),
    attachments: t.array(t.string()).optional().describe("Links attached when it was filed"),
    createdAt: t.timestamp(),
  },
});

/** Ontology-owned: one line of the chat an issue was filed from, so the issue shows what was asked. */
export const ConversationLine = object("ConversationLine", {
  id: "conversation_line",
  description: "A line of the conversation Ash filed an issue from.",
  key: "lineId",
  properties: {
    lineId: t.string(),
    issue: t.ref("NativeIssue"),
    position: t.int(),
    speaker: t.enum("person", "ash"),
    name: t.string(),
    text: t.string(),
    at: t.timestamp(),
  },
});

export const FactoryView = transactionalView("Factory", {
  key: "factory_key",
  tables: { factory: factoryRows, rules: stageRuleRows, mappings: trackerMappingRows },
  dependsOn: { objects: [Factory, StageSettings, TrackerMapping, Repository, NativeIssue, ConversationLine] },
});

const Line = z.object({ speaker: z.enum(["person", "ash"]), name: z.string().min(1).max(200), text: z.string().min(1).max(8000), at: z.iso.datetime() });
const RepositoryName = z.string().regex(/^[\w.-]+\/[\w.-]+$/);

export const createIssue = action("createIssue", {
  description:
    "Create an issue in the factory (key `factory`). It starts in Intake. From a chat, give `channel` (`app` or `slack`), `place`, who asked (`reporterName`) and the `conversation` it came from; leave `type` and `severity` out unless the person stated them.",
  view: FactoryView,
  kind: "txWrite",
  input: z.object({
    title: z.string().min(3).max(300),
    description: z.string().max(20_000).optional(),
    type: z.enum(issueTypes).optional(),
    severity: z.enum(severities).optional(),
    repository: RepositoryName.optional(),
    reporterName: z.string().max(200).optional(),
    channel: z.enum(["board", "app", "slack"]).default("board"),
    place: z.string().max(200).optional(),
    attachments: z.array(z.url()).max(20).default([]),
    conversation: z.array(Line).max(60).default([]),
  }),
  output: z.object({ issue: z.string(), key: z.string() }),
  reads: [Factory],
  edits: [Factory.issueCount, NativeIssue, ConversationLine],
  handler: ({ input, view, ctx }) => {
    const factory = view.get(Factory, view.key)!;
    const number = (factory.issueCount ?? 0) + 1;
    ctx.update(Factory, view.key, { issueCount: number });
    const key = `${factory.issuePrefix}-${number}`;
    const { conversation, ...fields } = input;
    const issue = ctx.create(NativeIssue, {
      ...fields,
      number,
      key,
      createdBy: ctx.principal.act[0] ?? ctx.principal.sub,
      chatThread: input.channel === "board" ? null : (ctx.principal.attrs.thread ?? null),
      createdAt: new Date().toISOString(),
    });
    conversation.forEach((line, position) => ctx.create(ConversationLine, { ...line, issue, position }));
    return { issue: `tilde:${key}`, key };
  },
});

const lower = (values: string[]) => [...new Set(values.map((v) => v.trim().toLowerCase()).filter(Boolean))];

const Rule = z.object({
  stage: z.enum(stages),
  autoStart: z.boolean(),
  who: z.enum(["anyone", "restricted"]),
  allowed: z.array(z.string().min(1).max(200)).max(100).default([]),
  triggerLabels: z.array(z.string().min(1).max(100)).max(20).default([]),
});

export const saveSettings = action("saveSettings", {
  description: "Save the stages' start rules (key `factory`): auto-start, who may start a stage, and its trigger labels. Identities and labels are stored lower case.",
  view: FactoryView,
  kind: "txWrite",
  input: z.object({ rules: z.array(Rule).min(1).max(stages.length) }),
  output: z.null(),
  reads: [StageSettings],
  edits: [StageSettings.autoStart, StageSettings.who, StageSettings.allowed, StageSettings.triggerLabels, StageSettings.updatedBy, StageSettings.updatedAt],
  handler: ({ input, view, ctx }) => {
    for (const rule of input.rules) {
      ctx.require(view.get(StageSettings, rule.stage), `the factory has no stage ${rule.stage}`);
      ctx.require(rule.who === "anyone" || rule.allowed.length > 0, `${rule.stage}: nobody could start it; name an identity or allow anyone`);
      ctx.update(StageSettings, rule.stage, {
        autoStart: rule.autoStart,
        who: rule.who,
        allowed: lower(rule.allowed),
        triggerLabels: lower(rule.triggerLabels),
        updatedBy: ctx.principal.sub,
        updatedAt: new Date().toISOString(),
      });
    }
    return null;
  },
});

export const saveFactory = action("saveFactory", {
  description:
    "Change the factory's own settings (key `factory`); what is left out stays. `name` appears in the agents' prompts; `issuePrefix` keys the issues made in Tilde from now on (`FAC` makes `FAC-12`); `autoStartFrom` (RFC 3339; an empty string for never) is when work starts by itself: nothing created before it does; `monitoringWindowHours` is how long the Monitor watches a merged change; `linearTeams` are the Linear team keys whose issues the factory takes (empty: every team).",
  view: FactoryView,
  kind: "txWrite",
  input: z.object({
    name: z.string().trim().min(1).max(100).optional(),
    issuePrefix: z.string().regex(/^[A-Z][A-Z0-9]{1,9}$/, "two to ten capital letters or digits, starting with a letter").optional(),
    autoStartFrom: z.string().max(40).optional(),
    monitoringWindowHours: z.number().int().min(1).max(24 * 30).optional(),
    linearTeams: z.array(z.string().min(1).max(20)).max(50).optional(),
  }),
  output: z.null(),
  reads: [Factory],
  edits: [Factory.name, Factory.issuePrefix, Factory.autoStartFrom, Factory.monitoringWindowHours, Factory.linearTeams],
  handler: ({ input, view, ctx }) => {
    ctx.require(view.get(Factory, view.key), "the factory has not loaded yet");
    const { linearTeams, autoStartFrom, ...fields } = input;
    ctx.require(!autoStartFrom || !Number.isNaN(Date.parse(autoStartFrom)), "autoStartFrom is an RFC 3339 time, or empty for never");
    const changed = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined));
    ctx.update(Factory, view.key, {
      ...changed,
      ...(autoStartFrom === undefined ? {} : { autoStartFrom: autoStartFrom ? new Date(autoStartFrom).toISOString() : null }),
      ...(linearTeams ? { linearTeams: lower(linearTeams) } : {}),
    });
    return null;
  },
});

const Commands = z.array(z.string().min(1).max(2000)).max(20).default([]);

export const saveRepository = action("saveRepository", {
  description:
    "Add a repository the factory works on, or replace what it says about one (key `factory`; by `fullName`, `owner/name`): what it is, the project it belongs to, the shell commands that install, test and lint it from its root in a sandbox, how to run its dev server, and the Sentry projects and CloudWatch alarm name prefixes that are its. Agents clone and push only the repositories the git connection reaches; this says which ones the factory works on and how.",
  view: FactoryView,
  kind: "txWrite",
  input: z.object({
    fullName: RepositoryName,
    defaultBranch: z.string().min(1).max(200).default("main"),
    project: z.string().max(100).optional(),
    description: z.string().max(2000).optional(),
    install: Commands,
    test: Commands,
    lint: Commands,
    devServerCommand: z.string().max(2000).optional(),
    devServerPort: z.number().int().min(1).max(65535).optional(),
    devServerReadyPath: z.string().max(500).optional(),
    sentryProjects: z.array(z.string().min(1).max(100)).max(50).default([]),
    alarmPrefixes: z.array(z.string().min(1).max(255)).max(50).default([]),
  }),
  output: z.object({ repository: z.string() }),
  reads: [Repository],
  edits: [Repository],
  handler: ({ input, view, ctx }) => {
    const record = {
      ...input,
      project: input.project ?? null,
      description: input.description ?? null,
      devServerCommand: input.devServerCommand ?? null,
      devServerPort: input.devServerPort ?? null,
      devServerReadyPath: input.devServerReadyPath ?? null,
      sentryProjects: lower(input.sentryProjects),
    };
    const existing = view.all(Repository).find((r) => r.fullName.toLowerCase() === input.fullName.toLowerCase());
    if (!existing) return { repository: ctx.create(Repository, record) };
    ctx.update(Repository, existing.repositoryId, record);
    return { repository: existing.repositoryId };
  },
});

export const removeRepository = action("removeRepository", {
  description: "Stop working on a repository (key `factory`; by `fullName`). Its issues and pull requests stay.",
  view: FactoryView,
  kind: "txWrite",
  input: z.object({ fullName: RepositoryName }),
  output: z.null(),
  reads: [Repository],
  edits: [Repository],
  handler: ({ input, view, ctx }) => {
    const existing = view.all(Repository).find((r) => r.fullName.toLowerCase() === input.fullName.toLowerCase());
    ctx.require(existing, `the factory does not work on ${input.fullName}`);
    ctx.delete(Repository, existing!.repositoryId);
    return null;
  },
});

const Mapping = z.object({
  key: z.string().max(100),
  labels: z.array(z.string().min(1).max(100)).max(50).optional(),
  means: z.string().max(20).optional(),
});

export const saveMappings = action("saveMappings", {
  description:
    "Change how trackers read (key `factory`), by mapping key `<tracker>:<kind>:<value>` (getFactory lists them): for a `type` or `severity` mapping, `labels` are the tracker's label names that mean that type or severity; for Linear's `priority` (1 urgent to 4 low) the severity it means, and for Linear's workflow `state` types the issue state it means, as `means`.",
  view: FactoryView,
  kind: "txWrite",
  input: z.object({ mappings: z.array(Mapping).min(1).max(100) }),
  output: z.null(),
  reads: [TrackerMapping],
  edits: [TrackerMapping.labels, TrackerMapping.means],
  handler: ({ input, view, ctx }) => {
    for (const m of input.mappings) {
      const row = view.get(TrackerMapping, m.key);
      ctx.require(row, `the factory has no tracker mapping ${m.key}`);
      if (row!.kind === "type" || row!.kind === "severity") {
        ctx.require(m.labels, `${m.key}: give the labels that mean ${row!.value}`);
        ctx.update(TrackerMapping, m.key, { labels: lower(m.labels!) });
      } else {
        const allowed: readonly string[] = row!.kind === "priority" ? severities : states;
        ctx.require(m.means && allowed.includes(m.means), `${m.key}: means one of ${allowed.join(", ")}`);
        ctx.update(TrackerMapping, m.key, { means: m.means });
      }
    }
    return null;
  },
});

export const settingsActions = [saveSettings, saveFactory, saveRepository, removeRepository, saveMappings];
export const factoryActions = [createIssue, ...settingsActions];
