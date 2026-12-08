/**
 * What the agents' configurations (agents/<key>/tilde.config.ts) share: the tools every stage agent reads
 * with, the monitoring tools of whichever providers are connected, the sandboxes, and the model
 * settings each agent declares. Plain `@trytilde/iac` values.
 */
import type { Blueprint, Egress, RemovedSource, Routine, TildeSandboxImage, ToolSelection } from "@trytilde/iac";
import { awsMonitor, factoryOntology, git, linearTracker, sentryMonitor, tildeSandbox } from "../../connections.ts";
import { type Stage, stageRequested, triggerTemplate } from "../../ontologies/factory/lifecycle.ts";

/**
 * An agent's model on Tilde's managed inference connection (`tilde/inference`, its alias
 * `default`): a Vercel AI Gateway id (`provider/model`, such as `zai/glm-5.3`), spoken to through
 * the gateway's Anthropic-compatible API. `maxSteps` is the most model steps one run may take.
 */
export type Model = { id: string; maxSteps: number };

export const capabilities = {
  threadRead: "BINARY_PERMISSION_YES",
  workRead: "BINARY_PERMISSION_YES",
  workWrite: "BINARY_PERMISSION_YES",
  runUpdate: "BINARY_PERMISSION_YES",
  toolsInvoke: { mode: "TARGET_SELECTION_ALL" },
};

/** The ontology's reads every agent has: the board's cards, search, incidents, the factory itself, and what a thread works on. */
export const ontologyReads = ["getIssue", "findIssues", "findIncidents", "getFactory", "getThreadWork", "getPullRequest", "listPullRequests"];

/** The ontology's handlers an agent calls, beside the reads. */
export const ontology = (...handlers: string[]) => factoryOntology.untypedTools(...ontologyReads, ...handlers);

/** Reading the forge: code, history, issues, pull requests and CI. */
export const gitReads = git.tools(
  "github_compare_refs",
  "github_get_file_content",
  "github_get_issue",
  "github_get_pull_request",
  "github_get_repo",
  "github_get_tree",
  "github_get_workflow_run_logs",
  "github_list_branches",
  "github_list_check_runs_for_ref",
  "github_list_issue_comments",
  "github_list_pull_request_commits",
  "github_list_pull_request_files",
  "github_list_pull_request_review_comments",
  "github_list_pull_request_reviews",
  "github_list_pull_requests",
  "github_list_workflow_jobs",
  "github_list_workflow_runs",
  "github_search_code",
  "github_search_issues",
);

/** Reading whichever monitoring is connected. None connected: no tools, and the prompts say to work without. */
export const monitoringReads: (ToolSelection | RemovedSource)[] = [
  ...(sentryMonitor
    ? [sentryMonitor.tools("sentry_get_event_stacktrace", "sentry_get_issue_breadcrumbs", "sentry_get_issue_details", "sentry_get_issue_tag_values", "sentry_get_trace_details", "sentry_search_events", "sentry_search_issue_events", "sentry_search_issues")]
    : []),
  ...(awsMonitor ? [awsMonitor.tools("aws_call_aws")] : []),
];

/** Reading Linear, when it is connected. */
export const linearReads: ToolSelection[] = linearTracker ? [linearTracker.untypedTools("get_issue", "search_issues")] : [];

/** The managed Tilde sandbox image: Node.js, Python, or both with Docker (for repositories whose tests need services). */
const image: TildeSandboxImage = "debian-full";
/** Who the commits agents make are by. */
const identity = {
  GIT_AUTHOR_NAME: "Factory",
  GIT_AUTHOR_EMAIL: "factory@trytilde.ai",
  GIT_COMMITTER_NAME: "Factory",
  GIT_COMMITTER_EMAIL: "factory@trytilde.ai",
};
const timings = { sleepAfterSeconds: 600, terminateAfterSeconds: 604800, connectTimeoutSeconds: 120 };
/**
 * The repositories the sandboxes reach: empty is every repository the git connection reaches (a
 * GitHub App's installation chooses them). Which of them the factory works on is its data
 * (the ontology's Repository), so adding one takes no deploy; name repositories here to narrow
 * the grant further.
 */
const repositories: string[] = [];

/**
 * Reading the organization's services from a sandbox, for whichever are connected: Sentry's API
 * (`sentry-cli`, `$SENTRY_URL/api/0/...`), Linear's GraphQL API (`$LINEAR_API_URL`) and CloudWatch
 * Logs and metrics (the AWS CLI: `aws logs filter-log-events --region ...`). Each goes through
 * Tilde's egress gateway, which adds the credential, and reads only: no issue updates, no
 * mutations, read-only AWS actions. Writes stay the agents' tools.
 */
const serviceReads: Egress[] = [
  ...(sentryMonitor ? [{ slug: "sentry", connection: sentryMonitor, config: { issue_writes: false } }] : []),
  ...(linearTracker ? [{ slug: "linear", connection: linearTracker, config: { mutations: [] } }] : []),
  ...(awsMonitor ? [{ slug: "aws", connection: awsMonitor, config: { services: ["logs", "monitoring"], read_only: true } }] : []),
];

/**
 * A sandbox per thread that can clone the organization's repositories and nothing more: the Planner
 * reads code in it and the Reviewer runs a pull request's tests. The sandbox holds no
 * credential; git and the services it reads (`serviceReads`) go through Tilde's egress gateway.
 */
export const readerSandbox: Blueprint = {
  name: "factory-reader",
  connection: tildeSandbox,
  template: image,
  reuse: "thread",
  timings,
  env: identity,
  egress: [{ slug: "github", connection: git, config: { repositories, push: { branches: [] }, pull_requests: false } }, ...serviceReads],
};

/** The Engineer's sandbox: the same, and it may push `factory/*` branches and open pull requests. */
export const engineerSandbox: Blueprint = {
  name: "factory-engineer",
  connection: tildeSandbox,
  template: image,
  reuse: "thread",
  timings,
  env: identity,
  egress: [{ slug: "github", connection: git, config: { repositories, push: { branches: ["factory/*"] }, pull_requests: true } }, ...serviceReads],
};

/**
 * The routine that starts a stage's agent: the ontology's `StageRequest` created signal
 * (requests.ts `signals`) on the environment's own connection, for that stage.
 * Its prompt opens with the trigger block the agent's code parses (lifecycle.ts `parseTrigger`);
 * each firing is a new thread, which is the run's own conversation on the board.
 */
export const stageRoutine = (stage: Stage, name: string, work: string): Routine => ({
  name,
  signal: { connection: factoryOntology, type: stageRequested.type, filters: { stage: [stage] } },
  threadTitle: `${name}: {{ key }}`,
  prompt: `${triggerTemplate}\n\n${work}`,
  enabled: true,
});
