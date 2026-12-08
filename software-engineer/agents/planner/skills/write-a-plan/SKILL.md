---
name: write-a-plan
description: The shape of a plan and how to end planning with submitPlan (plan, needs_info or send_back).
---

# Write a plan

`submitPlan` `{ key, input: { decision, plan?, summary, reason? } }`.

## `decision: "plan"`

`plan` is Markdown with these sections, in this order. Leave a section out only when it would be
empty.

```
## Goal
One or two sentences: what will be true when this is done, in terms a reviewer can check.

## Cause            (bugs only)
What is wrong and where: file, function, line. "Confirmed" (say how) or "Hypothesis"
(say what would confirm it).

## Changes
1. `path/to/file.ts`: what changes and why here.
2. ...
Order them the way they should be built. Name new files. Name the functions and types touched.

## Tests
- The failing test to write first (bugs): what it does and where it lives.
- Tests to add or change, by file.
- Commands that must pass, from the repository's settings: install, test, lint.
- How to see it working locally, if the repository has a dev server.

## Out of scope
What this plan deliberately does not do.

## Risks
What could break, migrations or data changes, anything a person must decide before merge.
```

`summary` is three or four sentences for the board: the approach and its size (files, rough
effort), and anything a person should know before starting the build.

Check the plan before you submit it:

- Every file and function it names exists (or is marked new). You read each one.
- The test commands are the repository's own.
- Nothing in "Changes" lacks a matching line in "Tests", unless you say why it cannot be tested.
- It answers the issue's acceptance, including what the Triager's summary asked you to look at.

The issue then waits for the build: by the factory's settings it starts by itself or when a
person presses Start or adds the trigger label. Post one message in this thread saying the plan
is ready and what it waits for.

## `decision: "needs_info"`

One fact only a person has blocks the plan (which of two behaviours is wanted, a product
decision). Ask it in this thread and on the tracker issue (`github_add_issue_comment`), one
specific question with the options. `summary` says what you asked and what you will do with
either answer. When a person answers here, finish the plan and submit again.

## `decision: "send_back"`

The issue is not ready to plan. `reason` says exactly what triage must settle: "the report
describes two unrelated defects (X and Y); split it", "the code lives in `acme/web`, not
`acme/api`". The issue returns to the Triager with your reason.
