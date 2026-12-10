# CI triage

Explains failed CI checks on pull requests. It comments once and never reruns a job, pushes or merges.

When a CI check fails, it will:

1. Find the failed run and read the failing job's log.
2. Name the first real error and its kind: test, build, flaky or configuration.
3. Check whether the pull request touched the failing code.
4. Comment on the pull request with the error, the file and a next step.

## Needs

| | |
|---|---|
| A code host with CI, such as GitHub with GitHub Actions | The code uses a GitHub connection named `github`, of type `github_app` |

Any other provider works. Connect it in Tilde, or add its MCP server. Then change the connection's `.ref(...)` line in `src/index.ts`, and the tool names beside it to the ones your provider offers. Only a connection that sends CI signals can start the routine.

`tilde deploy --dry-run` links to any connection you are missing.

## Build it with your coding agent

Paste this into Claude Code, Codex or Cursor:

```text
Read https://trytilde.ai/docs/new-agent-prompt.md and follow it to build and deploy a Tilde agent with me. Template: https://github.com/trytilde/examples/tree/main/agents/ci-triage
```

## Set up

Do these once.

1. **Install the GitHub App** on the repositories it may watch, and only those.
2. **Turn the routine on**: `tilde agent routines ci-triage`, then `tilde agent update-routine <routine-id> --enabled true`.

## Run

After `pnpm install` at the repo root:

```sh
tilde deploy --dry-run   # show the plan
tilde deploy
```

Then try it:

```sh
tilde agent test ci-triage "The latest CI run on <owner>/<repo> failed. Find out why."
```

## See its telemetry

Tilde exports the agent's logs and traces with no setup.

```sh
tilde traces search ci-triage --since 1h
tilde logs search ci-triage --since 1h
```

A trace holds each model call and each tool call. This agent has no code of its own to add spans to.

## Change

- The kinds of failure and what the comment holds: `prompts/instructions.md`
- Which checks start it: add `filters` to the routine in `src/index.ts`, such as `{ "check_run.name": ["test"] }`
