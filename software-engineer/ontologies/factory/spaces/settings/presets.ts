// The factory's settings as the Settings space edits them: a start rule per stage (the
// ontology's `StageRule`), what each stage's agent does, and presets that fill the form.
import { type Stage, type StageRule, stages } from "../../lifecycle.ts";

export type FactorySettings = Record<Stage, StageRule>;

/** What each stage's agent does, beside its name. */
export const stageAgents: Record<Stage, string> = {
  triage: "Classifies new issues, finds duplicates and references, and gives every incident an issue",
  planning: "Reads the code and writes the plan",
  in_progress: "Builds the plan in a sandbox and opens the pull request",
  review: "Reviews the pull request from a separate context",
  monitoring: "Watches the merged change for a regression",
};

const labels: Record<Stage, string[]> = { triage: ["factory:triage"], planning: ["factory:plan"], in_progress: ["factory:go"], review: [], monitoring: [] };
const every = (rule: (stage: Stage) => StageRule): FactorySettings => Object.fromEntries(stages.map((s) => [s, rule(s)])) as FactorySettings;

/** A preset fills the form from what is in it: the identities already named are kept. */
export const presets: { id: string; label: string; description: string; apply(current: FactorySettings): FactorySettings }[] = [
  {
    id: "hands-off",
    label: "Hands off",
    description: "Every stage starts by itself for anyone's issue. People merge.",
    apply: () => every((s) => ({ autoStart: true, who: "anyone", allowed: [], triggerLabels: labels[s] })),
  },
  {
    id: "approve-the-build",
    label: "Approve the build",
    description: "Agents triage and plan by themselves; building waits for a person's Start or the factory:go label.",
    apply: () => every((s) => ({ autoStart: s !== "in_progress", who: "anyone", allowed: [], triggerLabels: labels[s] })),
  },
  {
    id: "open-source",
    label: "Open source project",
    description: "Anyone can file. Agents start by themselves only for the identities you name: a maintainer's factory:go on a contributor's issue starts the build.",
    apply: (current) => {
      const maintainers = [...new Set(stages.flatMap((s) => current[s].allowed))];
      return every((s) => ({ autoStart: true, who: s === "review" || s === "monitoring" ? "anyone" : "restricted", allowed: s === "review" || s === "monitoring" ? [] : maintainers, triggerLabels: labels[s] }));
    },
  },
];
