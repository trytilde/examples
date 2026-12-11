/**
 * A CI triage agent in one file: what Tilde's registry holds for it and how it runs. The folder
 * is the agent: `prompts/instructions.md` is its system prompt.
 *
 * A failed CI check starts it (the routine below). It finds the failed run, reads the failing
 * job's log, names the cause and comments once on the pull request. It never reruns a job,
 * pushes a fix or merges.
 *
 * Connections are referenced, never created: `tilde deploy --dry-run` lists a missing one with a
 * link that creates it. Rename the reference below to your own connection's name.
 */
import { defineAgent, serve } from "@trytilde/agent";
import type { Routine } from "@trytilde/iac";
import { github } from "@trytilde/iac/connections";

/** The code: a GitHub App installed on the repositories it watches, connected in Tilde as `github/github`. */
const code = github.ref("github", { type: "github_app" });

/**
 * What starts it: a CI check that failed. Each firing is its own thread.
 *
 * Created disabled: turn it on in Tilde, or add `enabled: true` here to have the deploy turn it on.
 */
const checkFailed: Routine = {
  name: "Explain a failed check",
  signal: { connection: code, type: "github.ci_check.failed" },
  threadTitle: "{{ repository.full_name }} CI {{ check_run.name }}",
  prompt: `The CI check "{{ check_run.name }}" failed in {{ repository.full_name }} (conclusion: {{ check_run.conclusion }}). Find out why and report it.`,
};

export const agent = defineAgent({
  key: "ci-triage",
  name: "CI Triage",
  description: "Explains failed CI checks: reads the log, names the cause, comments on the pull request.",
  model: "anthropic/claude-sonnet-5.5",
  // Its own Tilde chat, open to the team. Without this the chat is private and nobody can test it.
  channels: [{ access: "public" }],
  maxSteps: 40,
  capabilities: { threadRead: true, toolsInvoke: "all" },
  concurrency: "queue",
  tools: [
    // Reads, and one write: a comment. No tool that reruns a workflow, pushes or merges.
    code.tools(
      "github_list_workflow_runs",
      "github_list_workflow_jobs",
      "github_get_workflow_run_logs",
      "github_list_pull_requests",
      "github_list_pull_request_files",
      "github_get_file_content",
      "github_list_issue_comments",
      "github_add_issue_comment",
    ),
  ],
  routines: [checkFailed],
});
export const handler = serve(agent);
