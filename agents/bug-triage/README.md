# Bug triage

Files the bug reports people post in a chat channel as tracked issues. It never changes an existing issue.

When someone posts in the bug channel, it will:

1. Decide whether the message is a bug report.
2. Search the tracker for a duplicate.
3. File one issue with a title, the steps and a severity, if there is no duplicate.
4. Reply in the thread with the issue's link.

## Needs

| | |
|---|---|
| A team chat, such as Slack | The code uses a Slack connection named `bugs`, of type `slack_app` |
| An issue tracker, such as Linear | The code uses a Linear connection named `linear` |

Any other provider works. Connect it in Tilde, or add its MCP server. Then change the connection's `.ref(...)` line in `src/index.ts`, and the tool names beside it to the ones your provider offers. Only a chat connection that sends signals can start the routine.

`tilde deploy --dry-run` links to any connection you are missing.

## Build it with your coding agent

Paste this into Claude Code, Codex or Cursor:

```text
Read https://trytilde.ai/docs/new-agent-prompt.md and follow it to build and deploy a Tilde agent with me. Template: https://github.com/trytilde/examples/tree/main/agents/bug-triage
```

## Set up

Do these once.

1. **Invite the Slack app** to your bug channel.
2. **Name the channel.** Set `bugChannel` in `src/index.ts` to the channel's ID.
3. **Turn the routine on** once a test issue reads the way you want: `tilde agent routines bug-triage`, then `tilde agent update-routine <routine-id> --enabled true`.

## Run

After `pnpm install` at the repo root:

```sh
tilde deploy --dry-run   # show the plan
tilde deploy
```

Then try it:

```sh
tilde agent test bug-triage "Triage this report: checkout fails on Safari 17 with a blank page after I press Pay. Chrome works."
```

## See its telemetry

Tilde exports the agent's logs and traces with no setup.

```sh
tilde traces search bug-triage --since 1h
tilde logs search bug-triage --since 1h
```

A trace holds each model call and each tool call. This agent has no code of its own to add spans to.

## Change

- What an issue holds and the severities: `prompts/instructions.md`
- Fewer runs: change the signal to `slack.app_mention`, so only messages that tag the app start it
