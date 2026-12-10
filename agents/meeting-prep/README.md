# Meeting prep

Writes a brief for each of today's meetings. It reads the calendar and the web and changes nothing.

Every weekday morning, or when you ask, it will:

1. Read today's calendar.
2. Skip meetings with nobody from outside your company.
3. Research each outside attendee and their company on the web.
4. Write one brief per meeting, with a source link for each fact.

## Needs

| | |
|---|---|
| A calendar, such as Google Calendar | The code uses a Google Calendar connection named `calendar` |
| A web search tool, such as Tavily | The code uses a Tavily connection named `tavily` |

Any other provider works. Connect it in Tilde, or add its MCP server. Then change the connection's `.ref(...)` line in `src/index.ts`, and the tool names beside it to the ones your provider offers.

`tilde deploy --dry-run` links to any connection you are missing.

## Build it with your coding agent

Paste this into Claude Code, Codex or Cursor:

```text
Read https://trytilde.ai/docs/new-agent-prompt.md and follow it to build and deploy a Tilde agent with me. Template: https://github.com/trytilde/examples/tree/main/agents/meeting-prep
```

## Run

After `pnpm install` at the repo root:

```sh
tilde deploy --dry-run   # show the plan
tilde deploy
```

Then try it:

```sh
tilde agent test meeting-prep "Write today's meeting briefs."
```

## See its telemetry

Tilde exports the agent's logs and traces with no setup.

```sh
tilde traces search meeting-prep --since 1h
tilde logs search meeting-prep --since 1h
```

A trace holds each model call and each tool call. This agent has no code of its own to add spans to.

## Change

- When it runs: `cron` of `Morning brief` in `src/index.ts` (UTC). Routines are created disabled.
- What a brief holds: `prompts/instructions.md`
- Where the brief goes: add a Slack or email channel to the agent
