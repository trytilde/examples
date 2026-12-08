---
name: open-the-pull-request
description: How to push the branch and write the pull request that describes the bug, its cause and the fix.
---

# Open the pull request

1. Push: `git push -u origin sentry/<branch>`. A refused push means the branch is not named
   `sentry/*`, the repository is not the one you were given, or the GitHub App may not write to
   it. Fix the name if that is it; otherwise stop and report the refusal's text. Do not look
   for another way to push.
2. `github_create_pull_request` from your branch to the default branch. Open it as a draft when
   tests that already failed before your change make CI red, or when you could not reproduce
   the error in a test.
   - Title: `<type>(<area>): <what changed>`, as the repository's history writes them.
   - Body:
     - **The bug**: what goes wrong and for whom, in a sentence or two, with the Sentry issue's
       short ID and link, how often it happens and since which release.
     - **The cause**: which value was wrong, where it came from, and the commit or pull request
       that introduced it if you found it.
     - **The fix**: what this changes and why that removes the cause.
     - **How it is proven**: the test that failed before and passes now, and the commands you
       ran with their results.
     - **Notes for the reviewer**: tests that already failed, anything you could not run, what
       you are least sure about.
     - A last line: "Opened by the Software Engineer agent from a Sentry issue. Review before
       merging."
3. Check the tool's answer for the pull request's number and link. Opening the pull request is
   where your work on the code ends: do not merge it, approve it or ask for it to be merged.
4. `sentry_add_issue_note` on the Sentry issue: the pull request's link and one sentence on the
   cause. Leave the issue unresolved.

## Ending without a pull request

Say which of these it is, in the conversation and in a note on the Sentry issue:

- **Nothing to fix here**: already fixed on the default branch (name the commit), not this
  repository's code, or a third party's failure. Give the evidence.
- **Blocked**: say exactly what you need and from whom ("the integration tests need a database
  the sandbox cannot start"). Push what you have to the branch first and name the branch.
- **Needs a decision**: the fix depends on what the behaviour should be. Describe the options
  and what each changes.
