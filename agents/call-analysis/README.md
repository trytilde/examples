# Call analysis

Summarises each sales or support call from its transcript. It logs the summary in your CRM and posts a short version in chat. It never emails a customer or changes a deal.

Every hour on weekdays, or when you ask, it will:

1. Find the calls that have a transcript and no summary in the CRM yet.
2. Write the summary, the action items with owners, and the objections as quotes.
3. Add one note on the CRM contact.
4. Post a short version in your chat channel.

## Needs

| | |
|---|---|
| A call recorder, such as Gong, Granola or Zoom | The code uses a Granola connection named `calls`, of type `api_key` |
| A CRM, such as HubSpot or Salesforce | The code uses a HubSpot connection named `hubspot`, of type `private_app` |
| A team chat, such as Slack | The code uses a Slack connection named `calls`, of type `slack_app` |

Any other provider works. Connect it in Tilde, or add its MCP server. Then change the connection's `.ref(...)` line in `src/index.ts`, and the tool names beside it to the ones your provider offers. Gong is not in the catalog: add its MCP server.

`tilde deploy --dry-run` links to any connection you are missing.

## Build it with your coding agent

Paste this into Claude Code, Codex or Cursor:

```text
Read https://trytilde.ai/docs/new-agent-prompt.md and follow it to build and deploy a Tilde agent with me. Template: https://github.com/trytilde/examples/tree/main/agents/call-analysis
```

## Set up

Do these once.

1. **Name the channel.** Set `summaryChannel` in `src/index.ts` to the channel's ID, and invite the Slack app to it.
2. **Turn the routine on** once a test summary reads the way you want: `tilde agent routines call-analysis`, then `tilde agent update-routine <routine-id> --enabled true`.

## Run

After `pnpm install` at the repo root:

```sh
tilde deploy --dry-run   # show the plan
tilde deploy
```

Then try it:

```sh
tilde agent test call-analysis "Analyse my most recent call that has a transcript. Do not post it in chat."
```

## See its telemetry

Tilde exports the agent's logs and traces with no setup.

```sh
tilde traces search call-analysis --since 1h
tilde logs search call-analysis --since 1h
```

A trace holds each model call and each tool call. This agent has no code of its own to add spans to.

## Change

- What the analysis holds: `skills/analyse-a-call/SKILL.md`
- How often it looks for calls: `cron` of `Analyse new calls` in `src/index.ts` (UTC)
- No chat post: remove the `chat` tool line in `src/index.ts`
