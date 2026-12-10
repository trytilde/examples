# Web monitor

Watches web pages you choose, such as competitors' pricing pages, and explains each change. It reports what the page says and does not guess.

When a watched page changes, and once a week, it will:

1. Read the changed page.
2. Say what changed in a few bullets, quoting prices and limits.
3. Say in one line why it matters, or "No action".
4. Write a weekly digest of every change, by competitor.

## Needs

| | |
|---|---|
| A web scraping tool that can watch pages, such as Firecrawl | The code uses a Firecrawl connection named `firecrawl`, of type `api` |

Any other provider works. Connect it in Tilde, or add its MCP server. Then change the connection's `.ref(...)` line in `src/index.ts`, and the tool names beside it to the ones your provider offers. Without change signals, keep only the weekly routine.

`tilde deploy --dry-run` links to any connection you are missing.

## Build it with your coding agent

Paste this into Claude Code, Codex or Cursor:

```text
Read https://trytilde.ai/docs/new-agent-prompt.md and follow it to build and deploy a Tilde agent with me. Template: https://github.com/trytilde/examples/tree/main/agents/web-monitor
```

## Set up

Do these once.

1. **Watch a page.** Ask the agent: `tilde agent test web-monitor "Watch https://example.com/pricing once a day."`
2. **Turn the routines on**: `tilde agent routines web-monitor`, then `tilde agent update-routine <routine-id> --enabled true` for each.

## Run

After `pnpm install` at the repo root:

```sh
tilde deploy --dry-run   # show the plan
tilde deploy
```

Then try it:

```sh
tilde agent test web-monitor "Summarise https://example.com/pricing as it is today."
```

## See its telemetry

Tilde exports the agent's logs and traces with no setup.

```sh
tilde traces search web-monitor --since 1h
tilde logs search web-monitor --since 1h
```

A trace holds each model call and each tool call. This agent has no code of its own to add spans to.

## Change

- What it reports: `prompts/instructions.md`
- When the digest runs: `cron` of `Weekly digest` in `src/index.ts` (UTC)
- Where the digest goes: add a Slack or email channel to the agent
