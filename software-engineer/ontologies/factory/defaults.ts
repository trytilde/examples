// The settings a new factory starts with, as plain data (no SDK imports: the ontology's reference
// data, the spaces and their stories read it). They are defaults only: what people and agents
// save in the Settings space wins, and a deploy never overwrites it (sources/reference.ts).
import { issueTypes, type IssueState, type IssueType, type Severity, severities, type Stage, type StageRule } from "./lifecycle.ts";

/**
 * Each stage's start rule as a new factory has it, until someone saves the Settings space (what
 * people and agents save there wins). Agents triage, plan, review and monitor by themselves;
 * building waits for a person to press Start or add `factory:go`.
 */
export const defaultRules: Record<Stage, StageRule> = {
  triage: { autoStart: true, who: "anyone", allowed: [], triggerLabels: ["factory:triage"] },
  planning: { autoStart: true, who: "anyone", allowed: [], triggerLabels: ["factory:plan"] },
  in_progress: { autoStart: false, who: "anyone", allowed: [], triggerLabels: ["factory:go"] },
  review: { autoStart: true, who: "anyone", allowed: [], triggerLabels: [] },
  monitoring: { autoStart: true, who: "anyone", allowed: [], triggerLabels: [] },
};

/**
 * How a tracker's own vocabulary reads in the factory, by default. Label names compare
 * case-insensitively; an issue whose labels name no type is typed by the Triager.
 */
const labels: Record<"github" | "linear", Record<"type", Partial<Record<IssueType, string[]>>> & Record<"severity", Partial<Record<Severity, string[]>>>> = {
  github: {
    type: { bug: ["bug"], feature: ["enhancement", "feature"], question: ["question"], chore: ["chore", "dependencies"], task: ["task"] },
    severity: { P0: ["p0", "critical"], P1: ["p1", "high"], P2: ["p2", "medium"], P3: ["p3", "low"] },
  },
  linear: {
    type: { bug: ["bug"], feature: ["feature", "improvement"], chore: ["chore"], question: ["question"] },
    severity: {},
  },
};
/** Linear's priority number (1 urgent to 4 low; 0 is none) as a severity. */
const linearPriorities: Record<string, Severity> = { "1": "P0", "2": "P1", "3": "P2", "4": "P3" };
/** Where a Linear issue stands when it arrives, by its workflow state's type. */
const linearStates: Record<string, IssueState> = { triage: "intake", backlog: "intake", unstarted: "intake", started: "in_progress", completed: "done", canceled: "cancelled" };

/** Every mapping a factory has: one per tracker, kind and value, so each can be saved by key. */
export const defaultMappings = [
  ...(["github", "linear"] as const).flatMap((tracker) => [
    ...issueTypes.map((value) => ({ tracker, kind: "type", value, labels: labels[tracker].type[value] ?? [], means: null })),
    ...severities.map((value) => ({ tracker, kind: "severity", value, labels: labels[tracker].severity[value] ?? [], means: null })),
  ]),
  ...Object.entries(linearPriorities).map(([value, means]) => ({ tracker: "linear", kind: "priority", value, labels: [], means })),
  ...Object.entries(linearStates).map(([value, means]) => ({ tracker: "linear", kind: "state", value, labels: [], means })),
].map((m) => ({ key: `${m.tracker}:${m.kind}:${m.value}`, ...m }));

