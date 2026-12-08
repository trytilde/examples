---
name: judge-a-regression
description: How to decide, with evidence, whether a merged change regressed: recurring attached incidents and new incidents that point at the change.
---

# Judge a regression

For one issue, with its merge (or deploy) time `T`:

## Its own incidents

`findIncidents` `{ issue: "<issue id>" }`. For each:

- `lastSeen` after `T` plus a few minutes of grace (events in flight at the deploy), or `state`
  `firing` after `T`: it recurred. Confirm with the provider that the new events are after the
  deploy and from the new release (`sentry_search_issue_events`; for an alarm, its history with
  `aws_call_aws`). An event from a client still running the old release is not a regression.
- `resolved`, or unresolved with `lastSeen` before `T`: quiet.

A fix whose incident recurs on the new release has not fixed it: regressed.

## New incidents

`findIncidents` `{ repository: "<owner/name>", since: "<T>" }`, leaving out the ones above. For
each one first seen after `T`:

- Does it point at the change? A stack frame in a file the pull request changed
  (`getPullRequest`, `github_list_pull_request_files`), an error in the route or job it touched,
  an alarm on the service it deployed that began at the deploy.
- If it does: regressed, and say which incident.
- If it clearly does not (another part of the system, began before `T`, another release): it is
  not this issue's; leave it to triage.
- If you cannot tell: not a regression by your word alone. Say so in the sweep's message and in
  the issue's thread, with the incident's link, and keep watching until the window ends.

## Without monitoring tools

Only the forge can speak: a revert of the pull request on the default branch
(`github_list_pull_requests`, a commit titled `Revert "..."`), or the default branch's checks
failing since the merge commit (`github_list_check_runs_for_ref`). Either is a regression. With
neither, say in `summary` that no monitoring is connected and what you could check.
