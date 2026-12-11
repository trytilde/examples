/**
 * A software engineer in one file: what Tilde's registry holds for it and how it runs. The folder
 * is the agent: `prompts/instructions.md` is its system prompt and `skills/` its skills.
 *
 * It fixes bugs. A new Sentry issue starts it (the routine below); it reads the error in Sentry,
 * clones the repository in a sandbox, reproduces the fault with a failing test, fixes it, runs
 * the tests, pushes a `sentry/*` branch and opens a pull request. It never merges: a person
 * reviews the pull request.
 *
 * Connections are referenced, never created: `tilde deploy --dry-run` lists a missing one with a
 * link that creates it. Rename the references below to your own connections' names.
 */
import { defineAgent, serve } from "@trytilde/agent";
import { egress, sandbox, type Routine } from "@trytilde/iac";
import { connection, github, sentry } from "@trytilde/iac/connections";

/** The repository it fixes, as `owner/name`. Change this to yours. */
const repository = "acme/api";

/** The code: a GitHub App installed on the repository, connected in Tilde as `github/github`. */
const code = github.ref("github", { type: "github_app" });
/**
 * The errors, connected in Tilde as `sentry/sentry`. The `token` type (an auth token of a Sentry
 * internal integration) is the one that delivers signals; see the README for its setup.
 */
const errors = sentry.ref("sentry", { type: "token" });

/**
 * Where it works: one Linux machine per thread, so per Sentry issue. It holds no credential.
 * `git clone https://github.com/...` and `git push` go through Tilde, which adds the GitHub
 * App's token and allows this grant and nothing more: this repository, branches named
 * `sentry/*` (never the default branch), and pull requests.
 */
const workspace = sandbox({
  name: "software-engineer",
  // Tilde Cloud's managed sandbox, which every team has. On self-hosted Tilde: an E2B or Modal
  // connection (`e2b.ref("<name>")`) and one of its templates.
  connection: connection.ref("tilde_sandbox/sandbox"),
  // Node.js, Python and Docker. `debian-node` or `debian-python` start faster.
  template: "debian-full",
  reuse: "thread",
  timings: { sleepAfterSeconds: 600, terminateAfterSeconds: 86400 },
  // Who its commits are by.
  env: {
    GIT_AUTHOR_NAME: "Software Engineer",
    GIT_AUTHOR_EMAIL: "software-engineer@example.com",
    GIT_COMMITTER_NAME: "Software Engineer",
    GIT_COMMITTER_EMAIL: "software-engineer@example.com",
  },
  egress: [egress("github", code, { repositories: [repository], push: { branches: ["sentry/*"] }, pull_requests: true })],
});

/**
 * What starts it: Sentry reporting a new issue at level error or fatal. Each firing is its own
 * thread and sandbox, and the run also receives the signal's data (Sentry's payload).
 *
 * Created disabled: turn it on in Tilde (the agent's Routines tab) once you have seen a pull
 * request you like, or add `enabled: true` here to have the deploy turn it on.
 */
const fixSentryIssue: Routine = {
  name: "Fix a Sentry issue",
  signal: {
    connection: errors,
    type: "sentry.issue.created",
    filters: { "data.issue.level": ["error", "fatal"] },
  },
  threadTitle: "{{ data.issue.shortId }} {{ data.issue.title }}",
  prompt: `Sentry reported a new issue: {{ data.issue.shortId }} "{{ data.issue.title }}" in {{ data.issue.culprit }} (Sentry issue ID {{ data.issue.id }}, project {{ data.issue.project.slug }}, {{ data.issue.permalink }}). The code is in the GitHub repository ${repository}. Find the cause, fix it in your sandbox and open a pull request, or say why there is nothing to fix.`,
};

export const agent = defineAgent({
  key: "software-engineer",
  name: "Software Engineer",
  description: "Fixes bugs Sentry reports: finds the cause, fixes it in a sandbox, opens a pull request.",
  model: "anthropic/claude-sonnet-5.5",
  // Its own Tilde chat, open to the team. Without this the chat is private and nobody can test it.
  channels: [{ access: "public" }],
  maxSteps: 150,
  capabilities: { threadRead: true, toolsInvoke: "all" },
  concurrency: "queue",
  tools: [
    errors.tools("sentry_get_issue_details", "sentry_get_event_stacktrace", "sentry_get_issue_breadcrumbs", "sentry_search_issue_events", "sentry_add_issue_note"),
    // No tool that merges, and none that writes anything but a pull request.
    code.tools("github_get_repo", "github_list_pull_requests", "github_create_pull_request"),
  ],
  // Gives it the sandbox tools: exec, exec_output, read_file, write_file, edit_file, apply_patch,
  // list_dir, glob and grep.
  sandbox: workspace,
  routines: [fixSentryIssue],
});
export const handler = serve(agent);
