# Release notes

Writes release notes from the pull requests merged since the last release. It publishes nothing: a person does.

Every Friday, or when you ask, it will:

1. Find the latest release.
2. List the pull requests merged since then and read each one.
3. Group the changes: breaking, new, improved, fixed.
4. List what it left out and why.

## Needs

| | |
|---|---|
| A code host, such as GitHub | The code uses a GitHub connection named `github`, of type `github_app` |

Any other provider works. Connect it in Tilde, or add its MCP server. Then change the connection's `.ref(...)` line in `src/index.ts`, and the tool names beside it to the ones your provider offers.

`tilde deploy --dry-run` links to any connection you are missing.

## Build it with your coding agent

Paste this into Claude Code, Codex or Cursor:

```text
Read https://trytilde.ai/docs/new-agent-prompt.md and follow it to build and deploy a Tilde agent with me. Template: https://github.com/trytilde/examples/tree/main/agents/release-notes
```

## Set up

Do these once.

1. **Name your repository.** Set `repository` in `src/index.ts` to `owner/name`.
2. **Turn the routine on**: `tilde agent routines release-notes`, then `tilde agent update-routine <routine-id> --enabled true`.

## Run

After `pnpm install` at the repo root:

```sh
tilde deploy --dry-run   # show the plan
tilde deploy
```

Then try it:

```sh
tilde agent test release-notes "Write the release notes for <owner>/<repo>: everything merged since the last release."
```

## See its telemetry

Tilde exports the agent's logs and traces with no setup.

```sh
tilde traces search release-notes --since 1h
tilde logs search release-notes --since 1h
```

A trace holds each model call and each tool call. This agent has no code of its own to add spans to.

## Change

- Your wording and groups: `skills/write-release-notes/SKILL.md`
- When it runs: `cron` of `Weekly release notes` in `src/index.ts` (UTC)
- Let it publish: add `github_create_release` to `tools` in `src/index.ts`
