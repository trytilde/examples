# Code review bot

Reviews pull requests. It comments and never approves, requests changes or merges.

It starts when a pull request opens, when one is marked ready for review, or when a comment
mentions it. It will:

1. Read the pull request and the reviews already on it.
2. Check the code out in a read-only sandbox.
3. Comment on each finding, on the line it applies to.
4. Post one summary: what changed, the findings and what it could not check.

It does not run tests or linters.

## Needs

| | |
|---|---|
| A GitHub App on the repositories to review | The code uses a GitHub connection named `github`, of type `github_app` |
| A sandbox | The code uses Tilde Cloud's sandbox with the `debian-node` image (Starter plan and up) |

If your connection has another name, change the `.ref(...)` line in `src/index.ts`.

`tilde deploy --dry-run` links to any connection you are missing.

## Build it with your coding agent

Paste this into Claude Code, Codex or Cursor:

```text
Read https://trytilde.ai/docs/new-agent-prompt.md and follow it to build and deploy a Tilde agent with me. Template: https://github.com/trytilde/examples/tree/main/agents/code-review-bot
```

## Set up

Do these once.

1. **Install the GitHub App** on the repositories it may review, and only those.
2. **Name the mention.** Set `mention` in `src/index.ts` to `@` plus your GitHub App's name.
3. **Turn the routines on.** In Tilde, open the agent's Routines tab and switch on the three
   routines.

Note: every comment a person writes starts a short run. A run for a comment that does not
mention the bot ends at once and writes nothing.

## Run

After `pnpm install` at the repo root:

```sh
tilde deploy --dry-run   # show the plan
tilde deploy
```

Try it in the agent's chat:

> Review https://github.com/<owner>/<repo>/pull/<number>

Or comment on a pull request: `@your-app-name review this PR`.

## See its telemetry

Tilde exports the agent's logs and traces with no setup.

```sh
tilde traces search code-review-bot --since 1h
tilde logs search code-review-bot --since 1h
```

A trace holds each model call and each tool call. This agent has no code of its own to add spans to.

## Change

- What counts as a finding: `prompts/instructions.md`
- Which pull requests start it: the routines' `filters` in `src/index.ts`
- Run the tests too: remove that rule in `prompts/instructions.md`
