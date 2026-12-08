---
name: open-the-pull-request
description: How to push the branch, open the pull request, get CI green and end the build with submitWork.
---

# Open the pull request

1. Push: `git push -u origin factory/<branch>`. A refused push means the branch name is not
   `factory/*` or the repository is not one of the factory's; fix the name, do not look for
   another way.
2. `github_create_pull_request` from your branch to the default branch. Draft only when
   pre-existing failures make CI red.
   - Title: `<type>(<area>): <what changed>`, as the repository's history writes them.
   - Body:
     - **Issue**: the tracker issue's link (`Fixes #<n>` for a GitHub issue of the same
       repository, so merging closes it; otherwise the link), and the incident's link if the
       issue has one.
     - **What and why**: what was wrong or wanted and what this changes, in a few sentences.
     - **How it is proven**: the tests added, and for a bug the test that failed before.
     - **Notes for the reviewer**: where you departed from the plan, pre-existing failures,
       anything you could not run.
     - A last line: "Opened by the factory's Engineer."
3. `reportProgress` "Waiting for CI".
4. Watch CI: `github_list_check_runs_for_ref` on your head commit every minute or so. For a
   failing check, read its log (`github_list_workflow_jobs`, `github_get_workflow_run_logs`),
   fix it in the sandbox, run the same command locally, commit and push. A check that fails the
   same way on the default branch is pre-existing: note it in the pull request and move on.
   After three rounds of fixes for the same check, stop and submit `blocked` with the log's
   relevant lines.
5. `submitWork` `{ key, input: { decision: "pull_request", pullRequest: "<owner>/<repo>#<n>", summary } }`.
   `summary` (Markdown): what you built, how it is proven, CI's state, and what the Reviewer
   should look at hardest.
6. Post one message in this thread: the pull request's link and a sentence on what it does.
   If the issue's tracker is Linear, also comment there with the link (`create_comment`, when you
   have Linear's tools).

The issue then waits for review.

## Ending without a pull request

- `blocked`: `reason` says exactly what you need and from whom ("the integration tests need a
  STRIPE_TEST_KEY the sandbox does not have"). Push what you have to the branch first and name
  the branch in `summary`. A person answers in this thread or starts the build again.
- `send_back`: the plan cannot be built as written. `reason` says what you found, with the
  evidence, and what the plan must change. The issue returns to the Planner.
