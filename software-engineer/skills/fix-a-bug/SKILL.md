---
name: fix-a-bug
description: How to set up the repository in the sandbox, reproduce a Sentry error with a failing test, fix its cause and run the repository's checks.
---

# Fix a bug

## Set up

1. `git clone https://github.com/<owner>/<repo>.git && cd <repo>`. The clone is on the default
   branch (`github_get_repo` names it if you need it).
2. Branch: `git switch -c sentry/<short-id>-<three-or-four-words>`, lower case
   (`sentry/api-123-null-warehouse`). Only `sentry/*` branches can be pushed.
3. Read the repository's `AGENTS.md` or `CLAUDE.md`, its README and its CI workflow
   (`.github/workflows/`) for how to install, test and lint. Install the way they do.
4. Run the tests once before changing anything and note what already fails. Those failures are
   not yours: do not fix or hide them, and name them in the pull request.

## Find the cause

Start from the stack trace's frames in the repository's own code, innermost first. Read the
function, then its callers, until you can say which value was wrong and where it came from. The
line that threw is often not the cause: a `null` dereference is caused where the `null` was
allowed in.

If the error first appeared in one release, read what changed there:
`git log --oneline -20 -- <file>` and `git blame -L <from>,<to> <file>` around the frame, then
the commit that introduced it. The fix should keep what that change meant to do.

If the stack trace's files or lines do not match the default branch, the code has moved since
the release Sentry saw: find the function by name (`grep`), and check whether the bug is already
fixed there. If it is, there is nothing to fix: say which commit fixed it.

## Reproduce first

Write the test that fails because of the bug, beside the nearest tests of that code and in
their style, and run it: it must fail with the error Sentry reported. Build its input from the
event (the arguments, the request's shape, the breadcrumbs), with made-up values in place of
anything personal.

If it passes, your cause is wrong. Look again; do not write the fix first and the test after.

If the error only shows in a running system and the repository documents a way to run it
locally, start it in the background, reproduce against it with `curl` or a script, and stop it
when done.

## Fix

Make the smallest change that removes the cause, written like the code around it: its naming,
its error handling, its test style. Then:

- run your test: it passes;
- run the whole test suite, not only your test;
- run the linter, formatter and type-checker the CI workflow runs.

Commit with a message that says what and why, as the repository's history writes them:
`fix(orders): guard missing warehouse on cancelled orders`. Then read your own diff
(`git diff <default-branch>...`): every changed line belongs to this bug; no debug output,
commented-out code or stray files.

If the suite cannot run in the sandbox (it needs a service you cannot start), run what can run
and rely on CI for the rest: say so in the pull request.
