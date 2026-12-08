# Sales

Qualifies an inbound lead and drafts the reply. It never sends email.

Give it a lead in chat. It will:

1. Look the person up in HubSpot.
2. Research the company on the web.
3. Score the fit. The score is code, so the same lead always gets the same score.
4. Draft a reply.
5. Log the score and the draft on the HubSpot contact.

## Needs

| | |
|---|---|
| HubSpot connection | named `hubspot` |
| Tavily connection | named `tavily` |

`tilde deploy --dry-run` links to any connection you are missing. If yours have other names,
change the two `.ref(...)` lines in `src/index.ts`.

## Run

After `pnpm install` at the repo root:

```sh
tilde deploy --dry-run   # show the plan
tilde deploy
```

Then try it in the agent's chat:

> New lead: Dana Reyes, VP Operations at a 300-person logistics company, wrote "we're replacing
> our current tool, can we see a demo next week?" dana@example.com

## Change

- Your ideal customer: `fit` and `scoreLead` in `src/index.ts`
- Your voice: `skills/write-the-reply/SKILL.md`
- Daily follow-ups: turn on the `Follow up` routine in the agent's Routines tab
