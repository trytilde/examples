# Code review bot

Reviews pull requests. A pull request opened or marked ready for review starts it, and so does a
comment that mentions it. It:

1. reads the pull request, its commits, and the reviews and comments already there;
2. checks the head commit out in a sandbox and reads the code around the change, with the
   repository's own `README.md`, `AGENTS.md` and `CLAUDE.md`;
3. posts each P0-P2 finding on the changed line it applies to;
4. posts one review summary: what changed, a confidence score, the findings, what it could not
   check and the commit it reviewed;
5. reads the review back before it says it posted one.

It reviews and never decides: it uses GitHub's `COMMENT` review event, has no tool that approves,
requests changes or merges, and its sandbox can read the repository and write nothing. It runs
no tests or linters.

## What it needs

| | |
|---|---|
| GitHub connection | `github/github`, a GitHub App (type `github_app`) installed on the repositories it reviews. Uses the pull request read tools, `github_create_pull_request_review_comment`, `github_reply_to_pull_request_review_comment`, `github_create_pull_request_review`, `github_submit_pull_request_review`, `github_add_issue_comment`, carries the sandbox's `git clone`, and sends the `github.pull_request.*` and `github.issue_comment.created` signals |
| Sandbox | `tilde_sandbox/sandbox`, Tilde Cloud's managed sandbox, which every team has. On self-hosted Tilde, an E2B or Modal connection: change `connection` and `template` of the blueprint in `src/index.ts` |
| Model | `anthropic/claude-sonnet-5.5` on Tilde's managed inference (Tilde Cloud). On self-hosted Tilde, add `inference: anthropic.ref("<name>")` and that provider's own model ID |

`tilde deploy --dry-run` lists whichever connection is missing, with a link that creates it. If
yours has another name, change `github.ref("github")` in `src/index.ts`.

## Set it up

The deploy creates the agent, its sandbox blueprint and its three routines. Three things are
yours to do, once:

1. **Install the GitHub App** on the repositories it may review, and only those: it can read
   and review every repository the App is installed on.
2. **Name the mention.** Set `mention` in `src/index.ts` to `@` and your GitHub App's name, the
   text a person writes in a comment to ask it for a review.
3. **Turn the routines on.** They are created disabled. In Tilde, the agent's Routines tab:
   "Review a new pull request", "Review a pull request marked ready" and "Answer a comment that
   mentions it"; or add `enabled: true` to each in `src/index.ts` and deploy.

Every comment a person writes on an issue or pull request starts a run of the third routine,
because a signal's filters cannot test whether a comment contains the mention. A run for a
comment that does not mention it ends at once and writes nothing to GitHub.

## Run and deploy

From this folder, after `pnpm install` at the repository's root:

```sh
tilde build                       # what a deploy would publish, into tilde-build/
tilde deploy --dry-run            # the plan and anything missing
tilde deploy                      # this agent only
tilde dev --url https://api.trytilde.ai --name "Code Review"   # run local code as the deployed agent
```

Try it before turning the routines on: in the agent's chat in Tilde, write `Review
https://github.com/<owner>/<repo>/pull/<number>`. On GitHub, comment `@your-app-name review this
PR`, or `@your-app-name full review` for a review from scratch.

## Adapt it

- **What counts as a finding, and the summary's shape:** `prompts/instructions.md`.
- **Which pull requests start it:** the routines' `filters` in `src/index.ts`. Add
  `"repository.full_name": ["acme/api"]` to take one repository, or
  `"pull_request.base.ref": ["main"]` for pull requests into one branch. Add a routine on
  `github.pull_request.synchronized` to review every push.
- **Which repositories the sandbox may clone:** pass `{ repositories: ["acme/api"] }` as the
  third argument of `egress(...)`.
- **Running the tests:** remove the rule in `prompts/instructions.md`, and use `debian-full`
  if they need Docker.
