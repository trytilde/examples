# Inbox triage

Labels unread email and drafts replies. It never sends, deletes or archives: a person sends the drafts.

Every hour on weekdays, or when you ask, it will:

1. Read each unread thread that has no triage label.
2. Label it: reply, waiting, read or ignore.
3. Draft a reply where one is needed, with `[TODO: ...]` where a fact is missing.
4. List what it did, replies first.

## Needs

| | |
|---|---|
| A mailbox, such as Gmail | The code uses a Google Mail connection named `inbox` |

Any other provider works. Connect it in Tilde, or add its MCP server. Then change the connection's `.ref(...)` line in `src/index.ts`, and the tool names beside it to the ones your provider offers.

`tilde deploy --dry-run` links to any connection you are missing.

## Build it with your coding agent

Paste this into Claude Code, Codex or Cursor:

```text
Read https://trytilde.ai/docs/new-agent-prompt.md and follow it to build and deploy a Tilde agent with me. Template: https://github.com/trytilde/examples/tree/main/agents/inbox-triage
```

## Set up

Do these once.

1. **Turn the routine on** once the labels and drafts read the way you want: `tilde agent routines inbox-triage`, then `tilde agent update-routine <routine-id> --enabled true`.

## Run

After `pnpm install` at the repo root:

```sh
tilde deploy --dry-run   # show the plan
tilde deploy
```

Then try it:

```sh
tilde agent test inbox-triage "Triage the unread mail that has no triage label yet."
```

## See its telemetry

Tilde exports the agent's logs and traces with no setup.

```sh
tilde traces search inbox-triage --since 1h
tilde logs search inbox-triage --since 1h
```

A trace holds each model call and each tool call. This agent has no code of its own to add spans to.

## Change

- The labels and when to draft: `prompts/instructions.md`
- How often it runs: `cron` of `Triage the inbox` in `src/index.ts` (UTC)
