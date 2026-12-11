import { defineAgent, serve } from "@trytilde/agent";
import type { Routine } from "@trytilde/iac";
import { github } from "@trytilde/iac/connections";

const code = github.ref("github", { type: "github_app" });

/** The repositories the digest covers, as `owner/name`. Change these to yours. */
const repositories = ["acme/api", "acme/web"];

// Cron is UTC. 07:00 UTC on weekdays.
const dailyDigest: Routine = {
  name: "Daily digest",
  cron: "0 7 * * 1-5",
  threadTitle: "Pull request digest",
  prompt: `Write today's pull request digest for ${repositories.join(", ")}.`,
};

export const agent = defineAgent({
  key: "pr-digest",
  name: "PR Digest",
  description: "Writes a daily digest of open pull requests: waiting, stale and failing.",
  model: "anthropic/claude-sonnet-5.5",
  // Its own Tilde chat, open to the team. Without this the chat is private and nobody can test it.
  channels: [{ access: "public" }],
  maxSteps: 40,
  capabilities: { threadRead: true, toolsInvoke: "all" },
  concurrency: "queue",
  tools: [
    // Reads only: no tool that comments, approves, merges or edits.
    code.tools(
      "github_list_pull_requests",
      "github_get_pull_request",
      "github_list_pull_request_reviews",
      "github_list_check_runs_for_ref",
    ),
  ],
  routines: [dailyDigest],
});
export const handler = serve(agent);
