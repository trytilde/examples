# Software engineer

Fixes the bugs your error tracker reports. It opens a pull request and never merges.

The code ships set up for Sentry. When Sentry reports a new error, it will:

1. Read the error in Sentry.
2. Check that no open pull request already fixes it.
3. Clone your repository in a sandbox and reproduce the error with a failing test.
4. Fix the cause and run your tests.
5. Push a `sentry/*` branch, open a pull request and link it on the Sentry issue.

## Needs

| | |
|---|---|
| An error tracker, such as Sentry | The code uses a Sentry connection named `sentry`, made with an internal integration's token |
| A GitHub App on your repository | The code uses a GitHub connection named `github`, of type `github_app` |
| A sandbox | The code uses Tilde Cloud's sandbox with the `debian-full` image (Starter plan and up) |

Any other error tracker works. Connect it in Tilde, or add its MCP server. Then change the
`errors` reference in `src/index.ts`, the tool names beside it and the routine's signal.

`tilde deploy --dry-run` links to any connection you are missing.

## Build it with your coding agent

Paste this into Claude Code, Codex or Cursor:

```text
Read https://trytilde.ai/docs/new-agent-prompt.md and follow it to build and deploy a Tilde agent with me. Template: https://github.com/trytilde/examples/tree/main/agents/software-engineer
```

## Set up

Do these once.

1. **Name your repository.** Set `repository` in `src/index.ts` to `owner/name`.
2. **Let the GitHub App push.** In GitHub, open the App's settings, set Repository permissions →
   Contents to **Read and write**, and accept the new permission on the installation.
3. **Send Sentry issues to Tilde.**
   1. In Tilde, open the Sentry connection and copy its webhook URL.
   2. In Sentry, create an Internal Integration with that webhook URL. Give it Issue & Event
      **Read & Write** and subscribe it to **issue** webhooks.
   3. Paste the integration's auth token and client secret into the Tilde connection.

   A connection made with "Sign in with Sentry" will not work: it sends no issues.
4. **Turn the routine on.** In Tilde, open the agent's Routines tab and switch on "Fix a Sentry
   issue".

## Run

After `pnpm install` at the repo root:

```sh
tilde deploy --dry-run   # show the plan
tilde deploy
```

Try it before turning the routine on. In the agent's chat:

> Fix Sentry issue API-123

## See its telemetry

Tilde exports the agent's logs and traces with no setup.

```sh
tilde traces search software-engineer --since 1h
tilde logs search software-engineer --since 1h
```

A trace holds each model call and each tool call. This agent has no code of its own to add spans to.

## Change

- Which issues start it: the routine's `filters` in `src/index.ts`
- How to install and test your repository: `skills/fix-a-bug/SKILL.md`
- The pull request's title and body: `skills/open-the-pull-request/SKILL.md`
