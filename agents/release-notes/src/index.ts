/**
 * A release notes writer in one file: what Tilde's registry holds for it and how it runs. The
 * folder is the agent: `prompts/instructions.md` is its system prompt and `skills/` its skills.
 *
 * Every Friday it reads the pull requests merged since the last release and writes release
 * notes for people who use the product. It publishes nothing: a person copies the notes into
 * the release.
 *
 * Connections are referenced, never created: `tilde deploy --dry-run` lists a missing one with a
 * link that creates it. Rename the reference below to your own connection's name.
 */
import { defineAgent, serve } from "@trytilde/agent";
import type { Routine } from "@trytilde/iac";
import { github } from "@trytilde/iac/connections";

/** The code: a GitHub App installed on the repository, connected in Tilde as `github/github`. */
const code = github.ref("github", { type: "github_app" });

/** The repository it writes notes for, as `owner/name`. Change this to yours. */
const repository = "acme/api";

/**
 * Cron is UTC: Fridays at 14:00.
 *
 * Created disabled: turn it on in Tilde, or add `enabled: true` here to have the deploy turn it on.
 */
const weeklyNotes: Routine = {
  name: "Weekly release notes",
  cron: "0 14 * * 5",
  threadTitle: "Release notes",
  prompt: `Write the release notes for ${repository}: everything merged since the last release.`,
};

export const agent = defineAgent({
  key: "release-notes",
  name: "Release Notes",
  description: "Writes release notes from the pull requests merged since the last release.",
  model: "anthropic/claude-sonnet-5.5",
  // Its own Tilde chat, open to the team. Without this the chat is private and nobody can test it.
  channels: [{ access: "public" }],
  maxSteps: 50,
  capabilities: { threadRead: true, toolsInvoke: "all" },
  concurrency: "queue",
  tools: [
    // Reads only. Add "github_create_release" to let it publish.
    code.tools(
      "github_list_releases",
      "github_list_tags",
      "github_compare_refs",
      "github_list_pull_requests",
      "github_get_pull_request",
    ),
  ],
  routines: [weeklyNotes],
});
export const handler = serve(agent);
