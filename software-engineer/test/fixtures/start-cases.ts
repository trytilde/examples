// The start rule's cases, shared by lifecycle.test.ts (the function) and models.test.ts (the
// `stage_requests` model): each is a stage's rule, what is known about an issue waiting at it,
// and whether its agent starts.
import type { StageRequestData, StageRule, StartFacts } from "../../ontologies/factory/lifecycle.ts";

export type StartCase = { name: string; rule: StageRule; facts: StartFacts; expected: StageRequestData["reason"] | null };

const open: StageRule = { autoStart: true, who: "anyone", allowed: [], triggerLabels: ["factory:go"] };
const manual: StageRule = { ...open, autoStart: false };
const maintainers: StageRule = { autoStart: true, who: "restricted", allowed: ["maintainer", "ann@acme.com"], triggerLabels: ["factory:go"] };
const fresh: StartFacts = { requested: false, fresh: true, reporter: "contributor", labels: [] };

export const startCases: StartCase[] = [
  { name: "auto-start, anyone", rule: open, facts: fresh, expected: "auto" },
  { name: "auto-start never touches a backlog", rule: open, facts: { ...fresh, fresh: false }, expected: null },
  { name: "auto-start off waits", rule: manual, facts: fresh, expected: null },
  { name: "a person's Start overrides the rule", rule: manual, facts: { ...fresh, fresh: false, requested: true }, expected: "person" },
  { name: "a trigger label starts a stage that does not start by itself", rule: manual, facts: { ...fresh, labels: [{ name: "factory:go", addedBy: "contributor" }] }, expected: "label" },
  { name: "a trigger label starts a backlog issue", rule: manual, facts: { ...fresh, fresh: false, labels: [{ name: "factory:go", addedBy: null }] }, expected: "label" },
  { name: "another label starts nothing", rule: manual, facts: { ...fresh, labels: [{ name: "bug", addedBy: "contributor" }] }, expected: null },
  { name: "restricted: an outsider's issue does not start by itself", rule: maintainers, facts: fresh, expected: null },
  { name: "restricted: an allowed reporter's issue does", rule: maintainers, facts: { ...fresh, reporter: "maintainer" }, expected: "auto" },
  { name: "restricted: an outsider's trigger label is ignored", rule: maintainers, facts: { ...fresh, labels: [{ name: "factory:go", addedBy: "contributor" }] }, expected: null },
  { name: "restricted: a maintainer's label on an outsider's issue starts it", rule: maintainers, facts: { ...fresh, labels: [{ name: "factory:go", addedBy: "maintainer" }] }, expected: "label" },
  { name: "restricted: a label nobody is known to have added is ignored", rule: maintainers, facts: { ...fresh, labels: [{ name: "factory:go", addedBy: null }] }, expected: null },
  { name: "an issue made in Tilde has no tracker reporter: its people were admitted already", rule: maintainers, facts: { ...fresh, reporter: null }, expected: "auto" },
];
