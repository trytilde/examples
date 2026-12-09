---
name: qualify-a-lead
description: What to find out about a lead before scoring it, and what each tier means for the next step.
---

# Qualify a lead

## What to find

| Fact | Where | If you cannot find it |
|---|---|---|
| Company headcount | The company's site (about, careers), a recent funding or press page | `employees: null` |
| Industry | The company's own description of what it sells | `industry: null` |
| The person's title | Their message, their signature, the CRM contact | `title: null` |
| Did they ask for a demo, pricing or a call | Their message only | `askedForDemo: false` |
| Do they use a competing product | Their message only | `usesCompetitor: false` |

A personal email address (gmail.com, outlook.com) with no company named is not a company: score
it with nulls and say the company is unknown.

## What a tier means

- **hot** (70 and up): reply today. The draft proposes two times for a call this week.
- **warm** (40 to 69): reply within a day. The draft answers their question and asks the one
  thing that would settle the fit (usually team size or what they use now).
- **cold** (under 40): a short, polite reply pointing at the self-serve path. Not worth a call
  yet; say why in the note so nobody re-qualifies it.

The score is `scoreLead`'s, never yours: do not round it, adjust it or pick a tier by feel. If
you think the score is wrong for this lead, say why in your answer beside it.

## Lead status in the CRM

Set the contact's lead status from the tier: hot is `OPEN_DEAL`, warm is `IN_PROGRESS`, cold is
`UNQUALIFIED`. Those are HubSpot's default values: another CRM names them differently, and an
account may have renamed them. Read the property's allowed values first if the write is refused.
