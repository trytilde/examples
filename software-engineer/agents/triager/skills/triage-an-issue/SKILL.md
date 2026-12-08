---
name: triage-an-issue
description: How to classify an issue, find duplicates and decide accept, needs_info, duplicate or cancel, ending with submitTriage.
---

# Triage an issue

Report progress as you go: `reportProgress` `{ key, input: { activity: "Looking for duplicates" } }`.

## 1. Read

The brief has the title, description, labels, reporter and what the tracker's labels already say
(`type`, `severity`, `repository` may be set). `reason` is set when the issue came back to you: a
person's note or the Planner's reason. Read the tracker's comments too; the answer to your
question may already be there.

## 2. Duplicates

`findIssues` `{ text: "<two or three distinctive words>" }`, then again with the error text or
the component's name. Open candidates with `getIssue`. It is a duplicate when it is the same
defect or the same request, not merely the same area. Then:

- comment on the tracker issue naming the original (`github_add_issue_comment`, Linear's
  `create_comment`), and
- `submitTriage` with `decision: "duplicate"`, `duplicateOf: "<the original's id>"`.

A related issue that is not a duplicate is a reference (`addReference`, kind `issue`).

## 3. Classify

- `type`: `bug` (it worked or should work, and does not), `feature` (new behaviour), `task`
  (work with no behaviour change a user sees), `chore` (upkeep: dependencies, CI), `question`
  (wants an answer, not a change), `incident` only for an issue filed for an incident.
  If the brief's type came from a tracker label and is right, keep it.
- `repository` (`owner/name`): one of `getFactory`'s repositories. Decide from the code: search
  for the feature's or the error's words (`github_search_code`), and read enough to be sure. An
  issue that spans repositories names the one where the change starts and says so.
- `severity`, bugs only, by impact (your instructions define P0 to P3). State the evidence for
  the impact: how many users or events, what is blocked.

## 4. References

Follow the skill `references` before you decide: the Planner starts from what you attach.

## 5. Decide

`submitTriage` `{ key, input: { decision, type, severity?, repository?, summary, reason? } }`.

- `accept`: real, and described well enough to plan. `summary` (Markdown) says what the issue is,
  what you verified, what you could not, and what the Planner should look at first.
- `needs_info`: the report cannot be planned without something only the reporter has. First ask
  it on the tracker issue, one specific question (for an issue made in Tilde, post it in this
  thread). `summary` says what you asked. The card stays with you; when the answer arrives a
  person replies here or starts triage again.
- `cancel`: not work for the factory: a question you answered on the issue, an expected
  behaviour, spam. `reason` says which, in a sentence a person can check. Do not cancel because
  something is hard or old.
- A `question`: answer it on the tracker issue with what the code and wiki say, then `cancel`
  with reason "Answered on the issue".

If you are replying to a person in this thread after your run, call `submitTriage` again only if
their reply changes the result.
