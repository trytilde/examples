# CRM

Keeps your CRM clean. It logs emails and meetings, fills empty fields and lists stale deals. It never deletes a record or overwrites a filled field.

Every weekday morning, for each new HubSpot contact, or when you ask, it will:

1. Read yesterday's emails and meetings.
2. Add one note per thread or meeting on the right contact.
3. Fill a field only when it is empty and the value is stated in the email or invite.
4. Check each open deal with `dealHealth` and list the stale ones with the reasons.

## Needs

| | |
|---|---|
| A CRM, such as HubSpot or Salesforce | The code uses a HubSpot connection named `hubspot`, type `private_app` |
| A mailbox, such as Gmail | The code uses a Google Mail connection named `inbox` |
| A calendar, such as Google Calendar | The code uses a Google Calendar connection named `calendar` |

Any other provider works. Connect it in Tilde, or add its MCP server. Then change the connection's `.ref(...)` line in `src/index.ts`, and the tool names beside it to the ones your provider offers.

`tilde deploy --dry-run` links to any connection you are missing.

## Build it with your coding agent

Paste this into Claude Code, Codex or Cursor:

```text
Read https://trytilde.ai/docs/new-agent-prompt.md and follow it to build and deploy a Tilde agent with me. Template: https://github.com/trytilde/examples/tree/main/agents/crm
```

## Set up

Do these once.

1. **Set what stale means.** Change `staleAfterDays` in `src/index.ts`.
2. **Add the HubSpot webhook** for the `New contact` routine: the connection's setup page shows the steps and the webhook URL. Without it, the sweep still runs.
3. **Turn the routines on** once a test sweep logs what you expect: `tilde agent routines crm`, then `tilde agent update-routine <routine-id> --enabled true`.

## Run

After `pnpm install` at the repo root:

```sh
tilde deploy --dry-run   # show the plan
tilde deploy
```

Then try it:

```sh
tilde agent test crm "Run the daily sweep: log yesterday's emails and meetings, fill empty fields, and list the stale deals."
```

## See its telemetry

Tilde exports the agent's logs and traces with no setup.

```sh
tilde traces search crm --since 1h
tilde logs search crm --since 1h
```

Each `dealHealth` call is a `dealHealth` span with `deal.stale` and `deal.quiet_days`.

## Change

- The note's format: `skills/log-an-activity/SKILL.md`
- What stale means: `staleAfterDays` and `dealHealth` in `src/index.ts`
- When it runs: `cron` of `Daily hygiene sweep` in `src/index.ts` (UTC), and the `hubspot.contact.created` signal of `New contact`
