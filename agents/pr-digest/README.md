# Pull request digest

Writes a daily digest of open pull requests. It only reads: it never comments, approves or merges.

Every weekday morning, or when you ask, it will:

1. List the open pull requests of your repositories.
2. Read each one's reviews and checks.
3. Sort them: failing, waiting for review, stale, ready.
4. Write one digest, oldest first.

## Needs

| | |
|---|---|
| A code host, such as GitHub | The code uses a GitHub connection named `github`, of type `github_app` |

Any other provider works. Connect it in Tilde, or add its MCP server. Then change the connection's `.ref(...)` line in `src/index.ts`, and the tool names beside it to the ones your provider offers.

`tilde deploy --dry-run` links to any connection you are missing.

## Build it with your coding agent

Paste this into Claude Code, Codex or Cursor:

```text
Read https://trytilde.ai/docs/new-agent-prompt.md and follow it to build and deploy a Tilde agent with me. Template: https://github.com/trytilde/examples/tree/main/agents/pr-digest
```

## Set up

Do these once.

1. **Name your repositories.** Set `repositories` in `src/index.ts`.
2. **Turn the routine on**: `tilde agent routines pr-digest`, then `tilde agent update-routine <routine-id> --enabled true`.

## Run

After `pnpm install` at the repo root:

```sh
tilde deploy --dry-run   # show the plan
tilde deploy
```

Then try it:

```sh
tilde agent test pr-digest "Write today's pull request digest for <owner>/<repo>."
```

## See its telemetry

Tilde exports the agent's logs and traces with no setup.

```sh
tilde traces search pr-digest --since 1h
tilde logs search pr-digest --since 1h
```

A trace holds each model call and each tool call. This agent has no code of its own to add spans to.

## Change

- The groups and what counts as stale: `prompts/instructions.md`
- When it runs: `cron` of `Daily digest` in `src/index.ts` (UTC)
- Post it in Slack: add a Slack connection's `slack_post_message` tool and name the channel in the instructions
