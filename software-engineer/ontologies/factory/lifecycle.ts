// The issue lifecycle, as plain data and pure functions: the states, the agent stage of each,
// what each agent's result does to an issue, and the rule that decides whether a stage's agent
// starts. No SDK imports: the ontology's handlers, the spaces and the agents all import this file,
// and test/lifecycle.test.ts runs it as it is. The one place that repeats a rule in SQL is
// requests.ts (`stage_requests`), which test/models.test.ts runs against the same cases.

export const states = ["intake", "triage", "planning", "in_progress", "review", "monitoring", "done", "cancelled"] as const;
export type IssueState = (typeof states)[number];

/** The states with an agent step, in order; the agent of each is its role. */
export const stages = ["triage", "planning", "in_progress", "review", "monitoring"] as const;
export type Stage = (typeof stages)[number];

export const roles = { triage: "triager", planning: "planner", in_progress: "engineer", review: "reviewer", monitoring: "monitor" } as const satisfies Record<Stage, string>;
export type Role = (typeof roles)[Stage];

export const issueTypes = ["bug", "feature", "task", "question", "incident", "chore"] as const;
export type IssueType = (typeof issueTypes)[number];
export const severities = ["P0", "P1", "P2", "P3"] as const;
export type Severity = (typeof severities)[number];

/** How far a stage's run has got. `needs_you` is any human checkpoint: a plan to agree, a pull request to merge, a question. */
export const runStatuses = ["running", "needs_you", "blocked", "failed", "done"] as const;
export type RunStatus = (typeof runStatuses)[number];

/**
 * The signal that starts a stage's agent: the ontology emits it once per `StageRequest` (requests.ts),
 * and each agent's routine takes the ones of its stage. `type` is the signal type the
 * environment's own `tilde_ontology` connection offers for it (requests.ts declares it).
 */
export const stageRequested = { type: "tilde_ontology.stage_request.created", object: "StageRequest" } as const;
export type StageRequestData = { subject: "issue" | "incident"; key: string; stage: Stage; attempt: number; reason: "auto" | "label" | "person" };

/** The stage whose agent works an issue in `state`: an issue in Intake is triaged first. */
export const stageOf = (state: IssueState): Stage | undefined => (state === "intake" ? "triage" : (stages as readonly string[]).includes(state) ? (state as Stage) : undefined);

/**
 * The state an issue shows: what the factory set, except that a tracker closing the issue closes
 * it here.
 */
export function effectiveState(issue: { state: IssueState | null; sourceState: IssueState }): IssueState {
  if (issue.sourceState === "done" || issue.sourceState === "cancelled") return issue.sourceState;
  return issue.state ?? issue.sourceState;
}

/**
 * The stage whose agent an issue waits for, if any. A card moves when the next agent picks it
 * up, so an issue stays where it is until then: a new issue waits in Intake for triage, a
 * finished stage's result names the next (`awaiting`), and an issue in Review whose pull request
 * merged waits for monitoring (nobody runs an action when GitHub merges).
 */
export function awaitedStage(issue: { state: IssueState; awaiting: Stage | null; pullRequestState?: "open" | "merged" | "closed" | null }): Stage | null {
  if (issue.state === "done" || issue.state === "cancelled") return null;
  if (issue.awaiting) return issue.awaiting;
  if (issue.state === "intake") return "triage";
  return issue.state === "review" && issue.pullRequestState === "merged" ? "monitoring" : null;
}

/** A stage's start rule, as the Settings space edits it. */
export type StageRule = {
  autoStart: boolean;
  /** Anyone, or only the identities in `allowed`. */
  who: "anyone" | "restricted";
  /** Tracker identities, lower case: a GitHub login (`octocat`), a Linear user's email or name. */
  allowed: string[];
  /** Tracker labels, lower case, that start the stage when added to an issue waiting at it. */
  triggerLabels: string[];
};

export type StartFacts = {
  /** A person pressed Start (or moved the card here) for this attempt. */
  requested: boolean;
  /** The factory's own work led here, or the issue was created after `autoStartFrom`: a backlog never starts by itself. */
  fresh: boolean;
  /** Who reported the issue at its tracker; null for an issue created in Tilde, whose people Cedar already admitted. */
  reporter: string | null;
  /** The issue's labels with who added each, where the tracker said. */
  labels: { name: string; addedBy: string | null }[];
};

const allowedBy = (rule: StageRule, identity: string | null) => rule.who === "anyone" || (identity !== null && rule.allowed.includes(identity.toLowerCase()));

/** Whether the stage's agent starts, and why. A person's Start always does; otherwise a trigger label an allowed identity added, else auto-start for an allowed reporter. */
export function startReason(rule: StageRule, facts: StartFacts): StageRequestData["reason"] | null {
  if (facts.requested) return "person";
  if (facts.labels.some((l) => rule.triggerLabels.includes(l.name.toLowerCase()) && allowedBy(rule, l.addedBy))) return "label";
  if (rule.autoStart && facts.fresh && (facts.reporter === null || allowedBy(rule, facts.reporter))) return "auto";
  return null;
}

/** What an agent submits at the end of its run, per stage. */
export type Outcome =
  | { stage: "triage"; decision: "accept" | "needs_info" | "duplicate" | "cancel" }
  | { stage: "planning"; decision: "plan" | "needs_info" | "send_back" }
  | { stage: "in_progress"; decision: "pull_request" | "blocked" | "send_back" }
  | { stage: "review"; decision: "approve" | "request_changes" }
  | { stage: "monitoring"; decision: "healthy" | "regressed" };

/**
 * What a result does: the stage the issue then waits for (or the end it reaches), or null when it
 * stays with this run, waiting on a person or the pull request; and how the run ends. Going back
 * always carries the agent's reason.
 */
export function transition(outcome: Outcome): { next: Stage | "done" | "cancelled" | null; run: RunStatus } {
  switch (outcome.stage) {
    case "triage":
      if (outcome.decision === "accept") return { next: "planning", run: "done" };
      if (outcome.decision === "needs_info") return { next: null, run: "needs_you" };
      return { next: "cancelled", run: "done" };
    case "planning":
      if (outcome.decision === "plan") return { next: "in_progress", run: "done" };
      if (outcome.decision === "needs_info") return { next: null, run: "needs_you" };
      return { next: "triage", run: "done" };
    case "in_progress":
      if (outcome.decision === "pull_request") return { next: "review", run: "done" };
      if (outcome.decision === "blocked") return { next: null, run: "blocked" };
      return { next: "planning", run: "done" };
    case "review":
      // An approved pull request waits in Review for a person to merge it; the merge is what the issue then waits on.
      return outcome.decision === "approve" ? { next: null, run: "needs_you" } : { next: "in_progress", run: "done" };
    case "monitoring":
      return outcome.decision === "healthy" ? { next: "done", run: "done" } : { next: "in_progress", run: "done" };
  }
}

/** A `<trigger>` block of `key: value` lines, as each agent's routine prompt renders the signal's data. */
export function parseTrigger(objective: string): StageRequestData | undefined {
  const block = /<trigger>\n([\s\S]*?)\n<\/trigger>/.exec(objective)?.[1];
  if (!block) return undefined;
  const facts: Record<string, string> = {};
  for (const line of block.split("\n")) {
    const at = line.indexOf(":");
    if (at > 0) facts[line.slice(0, at).trim()] = line.slice(at + 1).trim();
  }
  const attempt = Number(facts.attempt);
  if ((facts.subject !== "issue" && facts.subject !== "incident") || !facts.key || !(stages as readonly string[]).includes(facts.stage ?? "") || !Number.isInteger(attempt)) return undefined;
  const reason = facts.reason === "label" || facts.reason === "person" ? facts.reason : "auto";
  return { subject: facts.subject, key: facts.key, stage: facts.stage as Stage, attempt, reason };
}

/** The routine prompt's trigger block: template paths into the signal's data. */
export const triggerTemplate = `<trigger>
subject: {{ subject }}
key: {{ key }}
stage: {{ stage }}
attempt: {{ attempt }}
reason: {{ reason }}
</trigger>`;
