# Customer service

Answers support questions from your knowledge base, and hands the conversation to a person when
the knowledge base does not answer. It never guesses, never promises a refund and never changes
an account.

Its knowledge is:

- **`skills/`**, shipped with the code: how to answer, an example refund policy, when to escalate.
- **A Tilde wiki**, when you link one to the agent in Tilde: your help articles, which it then
  searches and reads with the wiki tools it is given. With no wiki it answers from its skills.

Handing over is the `escalate` tool, written in code: it puts a task on the conversation, marked
blocked, with a summary for the person who picks it up, and the agent tells the customer someone
will follow up.

## What it needs

| | |
|---|---|
| Connections | None. It answers in its own Tilde chat |
| Optional | A wiki linked to the agent in Tilde (read access). A channel customers write on: set `supportChannel` in `src/index.ts` to `slack.ref("<name>")` or `whatsapp.ref("<name>")` |
| Model | `anthropic/claude-sonnet-5.5` on Tilde's managed inference (Tilde Cloud). On self-hosted Tilde, add `inference: anthropic.ref("<name>")` and that provider's own model ID |

## Run and deploy

From this folder, after `pnpm install` at the repository's root:

```sh
tilde build                       # what a deploy would publish, into tilde-build/
tilde deploy --dry-run            # the plan and anything missing
tilde deploy                      # this agent only
tilde dev --url https://api.trytilde.ai --name "Customer Service"   # run local code as the deployed agent
```

Try it with `I bought this 10 days ago and it arrived broken, can I get my money back?` (it
explains the policy, asks for the order number and escalates) and `How do I export my data?`
(not in the example's knowledge, so it escalates instead of guessing).

## Adapt it

- **Your policies:** replace `skills/refunds/SKILL.md` and the product section of
  `skills/answer-from-the-knowledge-base/SKILL.md`; add a skill per policy.
- **Your help centre:** create a wiki in Tilde, add your articles, and link it to the agent.
- **When to hand over:** the `reason` values in `escalate` (`src/index.ts`) and the table in
  `skills/escalate/SKILL.md`.
- **Tell the team:** to post each escalation in a channel as well, add
  `slack.ref("<name>").tools("slack_post_message")` to `tools` and a line to
  `skills/escalate/SKILL.md` saying where to post.
- **Who may talk to it:** `channels` in `src/index.ts`. `public` is anyone the channel delivers.

## Licence

Apache-2.0: see [LICENSE](./LICENSE).
