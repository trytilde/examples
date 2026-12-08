---
name: address-review
description: How to continue on an existing pull request when the Reviewer requested changes or the Monitor saw a regression.
---

# Address a review or a regression

The brief's `reason` says why the issue is back, and `pullRequest` names the pull request.

## Requested changes

1. `getPullRequest` `{ id }`: the Reviewer's latest review (`reviews[0]`) and its `findings`;
   the unresolved `blocking` ones must be fixed, the `suggestion`s are yours to judge. Read
   people's review comments too (`github_list_pull_request_review_comments`,
   `github_list_pull_request_reviews`): a person's comment outranks the Reviewer's.
2. In the sandbox, check out the same branch (`git fetch origin <branch> && git switch <branch>`)
   and pull. Never start a new branch or pull request for the same issue.
3. Fix each blocking finding with its own commit where practical. If you disagree with one,
   do not ignore it: reply where it was raised with your reasoning and the evidence, and leave
   it for the Reviewer.
4. Run the full checks again (skill `build`, "Before you push"), push, and wait for CI (skill
   `open-the-pull-request`, step 4).
5. `submitWork` with `decision: "pull_request"` and the same `pullRequest`. `summary` lists each
   finding and what you did about it.

## A regression

The pull request is merged, so the fix is a new change:

1. Read the Monitor's reason and the incident it names (`getIssue`, `findIncidents`
   `{ issue }`, and the monitoring tools you have for the stack trace or the metric).
2. Decide with evidence whether the merged change caused it. If it did not, say so:
   `submitWork` `send_back` is wrong here; submit `blocked` with what you found, so a person
   decides.
3. If it did: branch from the current default branch as `factory/<issue-key>-regression`,
   reproduce the regression with a failing test, fix it, and open a new pull request that links
   the first one. If the right fix is to revert, open the revert as the pull request and say why.
4. `submitWork` with the new `pullRequest`.
