# Customer service

Answers support questions from your knowledge base. When the knowledge base has no answer, it
hands the conversation to a person. It never guesses and never promises a refund.

Its knowledge base is the `skills/` folder: how to answer, an example refund policy, when to
hand over. Add one skill per policy or help topic.

## Needs

Nothing. It answers in its own Tilde chat.

Optional: a place your customers already write, such as Slack, email or a chat embedded in your
site. Connect the channel in Tilde, then set `supportChannel` in `src/index.ts`. The code ships
with `supportChannel` set to `null`.

## Build it with your coding agent

Paste this into Claude Code, Codex or Cursor:

```text
Read https://trytilde.ai/docs/new-agent-prompt.md and follow it to build and deploy a Tilde agent with me. Template: https://github.com/trytilde/examples/tree/main/agents/customer-service
```

## Run

After `pnpm install` at the repo root:

```sh
tilde deploy --dry-run   # show the plan
tilde deploy
```

Then try it in the agent's chat:

> I bought this 10 days ago and it arrived broken, can I get my money back?

It explains the policy, asks for the order number and hands over.

## See its telemetry

Tilde exports the agent's logs and traces with no setup.

```sh
tilde traces search customer-service --since 1h
tilde logs search customer-service --since 1h
```

Each `escalate` call is an `escalate` span with `escalation.reason` and `escalation.urgent`.

## Change

- Your policies: `skills/refunds/SKILL.md`. Add one skill per policy.
- Your help articles: add one skill per topic in `skills/`.
- When to hand over: `escalate` in `src/index.ts` and `skills/escalate/SKILL.md`
