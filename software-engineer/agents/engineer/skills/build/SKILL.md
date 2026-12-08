---
name: build
description: How to set up the repository in the sandbox, reproduce a bug with a failing test and implement the plan with the repository's own checks passing.
---

# Build

Use the sandbox tools: `exec` for commands (long ones in the background, read with
`exec_output`), `read_file`, `edit_file`, `apply_patch`, `grep`, `glob`.

## Set up

1. `git clone https://github.com/<owner>/<repo>.git && cd <repo>`; check out the default branch
   from the repository's settings (your first message has them).
2. Branch: `git switch -c factory/<issue-key>-<three-or-four-words>`, lower case, the key without
   its tracker prefix and with `/` and `#` as `-` (`factory/eng-412-export-excel`,
   `factory/api-88-null-warehouse`). Only `factory/*` branches can be pushed.
3. Install with the settings' `install` commands. No commands there: read the README
   and the CI workflow and do what they do.
4. Run the settings' `test` commands once before changing anything, and note what already
   fails. Those failures are not yours; do not fix or hide them, and name them in the pull
   request.

`reportProgress` when each phase starts.

## A bug: reproduce first

Write the test that fails because of the bug, where the plan says (or beside the nearest tests
of that code), and run it: it must fail for the reason in the plan. If it passes, the cause is
not what the plan says. Look for ten minutes; if you find the real cause and the fix stays within
the plan's intent, continue and say so in the pull request. Otherwise `submitWork` with
`send_back` and what you found.

If the bug only shows in a running system and the repository has a dev server
(`devServerCommand` in its settings), start it in the background, wait for `devServerReadyPath`
on `devServerPort`, and reproduce against it
with `curl` or a script. Stop it when done.

## Implement

Work through the plan's "Changes" in order. Match the code around you: naming, error handling,
layout, test style. Add the tests the plan lists; new behaviour gets tests for the normal case,
the edge the issue is about, and the failure path.

Commit as you go in small commits with messages that say what and why:
`fix(orders): guard missing warehouse on cancelled orders`. No "wip".

## Before you push

Run, and make pass:

- the settings' `test` commands (the whole suite, not only your tests),
- its `lint` commands, and the formatter and type-checker the CI workflow runs.

Then read your own diff (`git diff <default-branch>...`): every changed line belongs to the
issue; no debug output, commented-out code or stray files.

If the suite cannot run in the sandbox (it needs a service you cannot start), run what can run,
and rely on CI for the rest: say so in the pull request.
