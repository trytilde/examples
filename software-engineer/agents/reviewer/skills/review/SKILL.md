---
name: review
description: The steps of reviewing a pull request in the sandbox and ending with recordReview and submitReview.
---

# Review

`reportProgress` `{ key: "<issue id>", input: { activity } }` as each phase starts.

## 1. What the change must do

`getIssue`: the description, the plan (its Goal, Changes, Tests, Out of scope) and the
Engineer's summary (the latest `in_progress` run). If the issue came back to review after
changes, `getPullRequest` shows your earlier rounds: start from the findings that were open.

## 2. Read the diff

`getPullRequest` for the checks and `pullRequestFiles` for the diff and the branch's file list.
Read every changed file, tests included. Then, in your sandbox (it can clone, it cannot push):

```
git clone https://github.com/<owner>/<repo>.git && cd <repo>
git fetch origin <branch> && git switch <branch>
git diff origin/<base>...HEAD --stat
```

Read each changed function in its file, its callers (`grep`) and what it calls.

## 3. Ask of the change

- **Does it do what the issue asks?** Every item of the plan's Changes is there or its absence
  is explained. Nothing beyond the issue rode along.
- **Is it correct?** Walk the changed paths with real inputs: the empty case, the boundary, the
  concurrent case, the failure of each call that can fail. What happens to existing data?
- **Is it proven?** For a bug: check out the test alone on the base
  (`git stash; git checkout origin/<base> -- <source files>` or revert the fix locally) and see
  it fail, then restore. New behaviour: tests for the normal case, the edge and the failure.
  Tests that assert nothing, or only that mocks were called, prove nothing.
- **Is it safe?** Input that reaches a query, a shell, a path, HTML or a log; authorization on
  new routes; secrets in code or fixtures; a migration that locks or cannot roll back.
- **Does it fit?** The codebase's patterns for errors, naming, layout; no weakened checks
  (skipped tests, loosened assertions, disabled rules, casts that silence the type-checker).

## 4. Run it

The repository settings' `install`, `test` and `lint` commands on the branch. Note failures that
also fail on the base as pre-existing. If CI is red on a check the change touches, that alone is
a blocking finding; if CI is still running, wait for it (`github_list_check_runs_for_ref`), a
few minutes at most, and say so if it has not finished.

## 5. Record and submit

1. `recordReview` `{ key: "<owner/repo#n>", input: { verdict, rating, model, summary, findings } }`:
   - `verdict`: `approved` only with no blocking finding; else `changes_requested`.
   - `rating`: out of 5. 5: merge as is. 4: sound, small suggestions. 3: works, needs changes
     before merge. 2: a real defect or missing proof. 1: wrong approach.
   - `model`: the model you run on, as you know it.
   - `summary`: what the change does, what you checked and ran, and your judgement, in a short
     paragraph.
   - `findings`: see the skill `findings`.
2. Comment on the pull request (`github_add_issue_comment`): the verdict, the summary and the
   blocking findings as a list with file and line. For a finding tied to one line you may also
   leave `github_create_pull_request_review_comment` there.
3. `submitReview` `{ key: "<issue id>", input: { decision, summary, reason? } }`:
   - `approve`: the issue stays in Review, waiting for a person to merge. Say in `summary` what
     the merger should know (a migration to run, a flag to set).
   - `request_changes`: `reason` is the list of what must change, in the order to fix it. The
     issue returns to the Engineer.

If a person replies in this thread disagreeing with a finding, weigh their evidence; if they are
right, mark it with `resolveFinding` and, if it changes the verdict, record a new round and
submit again.
