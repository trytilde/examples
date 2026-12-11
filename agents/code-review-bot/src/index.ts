/**
 * A pull request reviewer in one file: what Tilde's registry holds for it and how it runs. The
 * folder is the agent: `prompts/instructions.md` is its system prompt.
 *
 * A pull request opened or marked ready for review starts it, and so does a comment that
 * mentions it (the routines below). It reads the pull request with GitHub tools, checks the
 * head commit out in a sandbox to read the code around the change, posts P0-P2 findings on the
 * changed lines and one review summary. It never approves, requests changes or pushes.
 *
 * Connections are referenced, never created: `tilde deploy --dry-run` lists a missing one with a
 * link that creates it. Rename the reference below to your own connection's name.
 */
import { defineAgent, serve } from "@trytilde/agent";
import { egress, sandbox, type Routine } from "@trytilde/iac";
import { connection, github } from "@trytilde/iac/connections";

/** The code: a GitHub App installed on the repositories it reviews, connected in Tilde as `github/github`. */
const code = github.ref("github", { type: "github_app" });

/** What a person writes in a comment to ask for a review or a follow-up. Change it to your GitHub App's name. */
const mention = "@code-review-bot";

/**
 * Where it reads the code: one Linux machine per thread, so per review. It holds no credential:
 * `git clone https://github.com/...` goes through Tilde, which adds the GitHub App's token. The
 * grant has no `push` and no `pull_requests`, so the sandbox can only read; the review is
 * written with the GitHub tools.
 */
const workspace = sandbox({
  name: "code-review-bot",
  // Tilde Cloud's managed sandbox, which every team has. On self-hosted Tilde: an E2B or Modal
  // connection (`modal.ref("<name>")`) and one of its images.
  connection: connection.ref("tilde_sandbox/sandbox"),
  template: "debian-node",
  reuse: "thread",
  timings: { sleepAfterSeconds: 300, terminateAfterSeconds: 1800 },
  // No `repositories`: every repository the GitHub App is installed on.
  egress: [egress("github", code)],
});

/**
 * GitHub's webhook payload is the signal's data, so templates and filters name its paths.
 *
 * All three are created disabled: turn them on in Tilde (the agent's Routines tab), or add
 * `enabled: true` here to have the deploy turn them on. Each firing is its own thread and sandbox.
 */
const pullRequest = `pull request {{ repository.full_name }}#{{ pull_request.number }} "{{ pull_request.title }}" ({{ pull_request.html_url }})`;
const reviewOpened: Routine = {
  name: "Review a new pull request",
  signal: { connection: code, type: "github.pull_request.opened", filters: { "pull_request.draft": ["false"] } },
  threadTitle: "{{ repository.full_name }}#{{ pull_request.number }} {{ pull_request.title }}",
  prompt: `{{ sender.login }} opened ${pullRequest}. Review it.`,
};
const reviewReady: Routine = {
  name: "Review a pull request marked ready",
  signal: { connection: code, type: "github.pull_request.ready_for_review" },
  threadTitle: "{{ repository.full_name }}#{{ pull_request.number }} {{ pull_request.title }}",
  prompt: `{{ sender.login }} marked ${pullRequest} ready for review. Review it.`,
};
/**
 * Signal filters compare whole values, so "the comment mentions me" cannot be a filter: every
 * comment by a person starts a run, and the prompt ends the ones that are not for it.
 */
const answerComment: Routine = {
  name: "Answer a comment that mentions it",
  signal: { connection: code, type: "github.issue_comment.created" },
  threadTitle: "{{ repository.full_name }}#{{ issue.number }} comment by {{ sender.login }}",
  prompt: `{{ sender.login }} commented on {{ repository.full_name }}#{{ issue.number }} ({{ issue.html_url }}), comment ID {{ comment.id }}:

<comment>
{{ comment.body }}
</comment>

If the comment does not mention ${mention}, or #{{ issue.number }} is an issue and not a pull request, answer "Not for me." and do nothing else: call no tool. Otherwise do what it asks of you: a review of the pull request ("full review" means from scratch, anything else only what changed since your last review), or an answer to its question as a comment on the pull request.`,
};

export const agent = defineAgent({
  key: "code-review-bot",
  name: "Code Review",
  description: "Reviews pull requests: inline P0-P2 findings and a summary. It never approves or merges.",
  model: "anthropic/claude-sonnet-5.5",
  // Its own Tilde chat, open to the team. Without this the chat is private and nobody can test it.
  channels: [{ access: "public" }],
  maxSteps: 60,
  capabilities: { threadRead: true, toolsInvoke: "all" },
  concurrency: "queue",
  tools: [
    // Reads, and the writes a review is made of. No tool that approves, merges or edits the pull request.
    code.tools(
      "github_get_pull_request",
      "github_list_pull_request_files",
      "github_list_pull_request_commits",
      "github_list_issue_comments",
      "github_list_pull_request_reviews",
      "github_list_pull_request_review_comments",
      "github_create_pull_request_review_comment",
      "github_reply_to_pull_request_review_comment",
      "github_create_pull_request_review",
      "github_submit_pull_request_review",
      "github_add_issue_comment",
    ),
  ],
  // Gives it the sandbox tools: exec, exec_output, read_file, write_file, edit_file, apply_patch,
  // list_dir, glob and grep.
  sandbox: workspace,
  routines: [reviewOpened, reviewReady, answerComment],
});
export const handler = serve(agent);
