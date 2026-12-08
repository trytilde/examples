# Sales

Qualifies an inbound lead and drafts the reply. Give it a lead in chat (a form submission, an
email, a name and a company) and it:

1. looks the person up in HubSpot, and stops if the lead already has an owner and an open deal;
2. researches the company on the web;
3. scores the fit with `scoreLead`, a tool written in code, so the same lead always gets the same
   score and the reasons are listed;
4. drafts a reply for the tier (hot, warm, cold);
5. logs the contact, its lead status and a note with the score and the draft in HubSpot.

It drafts and never sends: it has no tool that sends email.

## What it needs

| | |
|---|---|
| HubSpot connection | `hubspot/hubspot`: HubSpot's MCP server, connected in Tilde. Uses `search_crm_objects`, `get_crm_objects`, `manage_crm_objects`, `search_owners` |
| Tavily connection | `tavily/tavily`: web research. Uses `search`, `extract` |
| Model | `anthropic/claude-sonnet-5.5` on Tilde's managed inference (Tilde Cloud). On self-hosted Tilde, add `inference: anthropic.ref("<name>")` and that provider's own model ID |

`tilde deploy --dry-run` lists whichever connection is missing, with a link that creates it. If
yours have other names, change `hubspot.ref("hubspot")` and `tavily.ref("tavily")` in
`src/index.ts`.

## Run and deploy

From this folder, after `pnpm install` at the repository's root:

```sh
tilde build                       # what a deploy would publish, into tilde-build/
tilde deploy --dry-run            # the plan and anything missing
tilde deploy                      # this agent only
tilde dev --url https://api.trytilde.ai --name "Sales"   # run local code as the deployed agent
```

Try it with: `New lead: Dana Reyes, VP Operations at a 300-person logistics company, wrote "we're
replacing our current tool, can we see a demo next week?" dana@example.com`

## Adapt it

- **Your ideal customer:** the `fit` numbers and the points in `scoreLead` (`src/index.ts`), and
  the tiers in `skills/qualify-a-lead/SKILL.md`.
- **Your voice:** `skills/write-the-reply/SKILL.md`.
- **Another CRM:** swap `hubspot.ref(...)` for `salesforce.ref(...)` or any connection, and name
  its tools; update the tool names in `prompts/instructions.md`.
- **Daily follow-ups:** the `Follow up` routine (weekdays 08:00 UTC) is created disabled. Turn it
  on in the agent's Routines tab, or add `enabled: true`.
- **Drafts in the inbox:** add `googleMail.ref("<name>").tools("google_mail_create_draft")` and
  tell the agent to save each draft there. Leave `google_mail_send_email` out unless you want it
  to send.

## Licence

Apache-2.0: see [LICENSE](./LICENSE).
