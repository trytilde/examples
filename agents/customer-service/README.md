# Customer service

Answers support questions from your knowledge base. When the knowledge base has no answer, it
hands the conversation to a person. It never guesses and never promises a refund.

Its knowledge comes from two places:

- `skills/`: how to answer, an example refund policy, when to hand over.
- A Tilde wiki, if you link one to the agent: your help articles.

## Needs

Nothing. Optional:

- A wiki linked to the agent in Tilde.
- A Slack or WhatsApp channel for customers: set `supportChannel` in `src/index.ts`.

## Run

After `pnpm install` at the repo root:

```sh
tilde deploy --dry-run   # show the plan
tilde deploy
```

Then try it in the agent's chat:

> I bought this 10 days ago and it arrived broken, can I get my money back?

It explains the policy, asks for the order number and hands over.

## Change

- Your policies: `skills/refunds/SKILL.md`. Add one skill per policy.
- Your help centre: create a wiki in Tilde and link it to the agent.
- When to hand over: `escalate` in `src/index.ts` and `skills/escalate/SKILL.md`
