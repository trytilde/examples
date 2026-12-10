# Sales

Qualifies an inbound lead and drafts the reply. It never sends email.

Give it a lead in chat, or let it pick up each new HubSpot contact. It will:

1. Look the person up in your CRM.
2. Research the company on the web.
3. Score the fit. The score is code, so the same lead always gets the same score.
4. Draft a reply.
5. Log the score and the draft on the CRM contact.

## Needs

| | |
|---|---|
| A CRM, such as HubSpot | The code uses a HubSpot connection named `hubspot`, type `private_app` |
| A web search tool, such as Tavily | The code uses a Tavily connection named `tavily` |

Salesforce or any other CRM works, and so does any other search tool. Connect it in Tilde, or
add its MCP server. Then change the connection's `.ref(...)` line in `src/index.ts`, and the
tool names beside it to the ones your provider offers.

`tilde deploy --dry-run` links to any connection you are missing.

## Build it with your coding agent

Paste this into Claude Code, Codex or Cursor:

```text
Read https://trytilde.ai/docs/new-agent-prompt.md and follow it to build and deploy a Tilde agent with me. Template: https://github.com/trytilde/examples/tree/main/agents/sales
```

## Run

After `pnpm install` at the repo root:

```sh
tilde deploy --dry-run   # show the plan
tilde deploy
```

Then try it in the agent's chat:

> New lead: Dana Reyes, VP Operations at a 300-person logistics company, wrote "we're replacing
> our current tool, can we see a demo next week?" dana@example.com

## See its telemetry

Tilde exports the agent's logs and traces with no setup.

```sh
tilde traces search sales --since 1h
tilde logs search sales --since 1h
```

Each `scoreLead` call is a `scoreLead` span with `lead.score` and `lead.tier`.

## Change

- Your ideal customer: `fit` and `scoreLead` in `src/index.ts`
- Your voice: `skills/write-the-reply/SKILL.md`
- New contacts: add the HubSpot webhook (the connection's setup page shows the steps), then turn on the `Qualify new contact` routine
- Daily follow-ups: turn on the `Follow up` routine in the agent's Routines tab
