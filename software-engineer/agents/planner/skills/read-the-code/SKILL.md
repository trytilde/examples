---
name: read-the-code
description: How to read a repository in the sandbox to plan a change, and what to record in the wiki.
---

# Read the code

Your sandbox is a Linux machine for this thread. It can clone the factory's repositories through
Tilde (it holds no credentials and cannot push), and read the connected services the same way:
`env | grep '^TILDE_EGRESS_'` lists them; `sentry-cli`, `$LINEAR_API_URL` and the AWS CLI
(CloudWatch Logs and metrics, `--region <region>`) are already pointed there.

1. Clone the issue's repository and check out its default branch:
   `git clone --depth 200 https://github.com/<owner>/<repo>.git && cd <repo>`.
   Use the sandbox tools: `exec` for commands, `grep`, `glob` and `read_file` for reading.
2. Orient yourself before searching for the issue: the README, the top-level layout, how tests
   are run (the repository's settings in your first message have the commands), any
   contributor or architecture notes.
3. Find the behaviour. Start from the references triage attached. Search for the user-visible
   words, the route, the error text. Read the function, its callers and its tests. Follow the
   data: where the value comes from and where it goes.
4. For a bug, find the cause. Read the history of the lines involved (`git log -L`, `git blame`)
   and the pull request triage marked as `introduced`, if any. If the repository's tests run in
   the sandbox, run the nearest ones to see what they cover; you may write a scratch test to
   confirm a cause, but your sandbox's changes go nowhere: describe the test in the plan.
5. Find what else depends on what will change: other callers, other packages, API clients,
   database migrations, configuration.
6. Note how this codebase does things you will ask the Engineer to do: naming, error handling,
   where tests live, how similar features were added.

Attach the code your plan rests on with `addReference` (kind `code`, a permalink at the commit
you read: `git rev-parse HEAD`), unless triage already did.

If installing takes more than a few minutes or needs services you cannot start, do not fight it:
plan from reading, and say in the plan which commands you could not run.

## The wiki

With `wiki.write`, record what you had to work out and the next reader would too, in the
repository's folder: how a subsystem is put together (`<repo>/architecture/<area>`), how to run
or test something that was not obvious (`<repo>/development`), a convention the code follows
(`<repo>/conventions`). Read the existing page first and edit it; keep entries short, with
links to the code. The plan itself does not go in the wiki.
