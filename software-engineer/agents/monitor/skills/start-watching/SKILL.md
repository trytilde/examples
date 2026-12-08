---
name: start-watching
description: What to do when started for an issue whose pull request has merged: decide what to watch and record the window with watchUntil.
---

# Start watching

1. `getIssue` `{ id }`: the pull request (`row.pull`), the issue's `incidents`, the Triager's
   and the Engineer's summaries. `getPullRequest` for what changed (its files) and when it
   merged. `getFactory` for `monitoringWindowHours`.
2. Decide whether anything observable can regress. If the change touches only documentation,
   tests, comments or tooling that does not ship: `submitMonitoring`
   `{ key, input: { decision: "healthy", summary } }` now, saying why no watch is needed.
3. Otherwise work out what to watch and write it down, because the sweep that settles this issue
   is another run that only has what you record:
   - the incidents attached to the issue: each should stop recurring (note each one's last-seen
     time now, from `findIncidents` `{ issue }`);
   - the repository's other signals the change could move: the Sentry project, the alarms of
     its service (`findIncidents` `{ repository }` shows what exists);
   - when the change actually reached production, if you can tell (a release in Sentry, a
     deploy workflow run on the merge commit: `github_list_workflow_runs`). Merged is not
     deployed: if the deploy is later than the merge, count the window from the deploy.
4. `watchUntil` `{ key, input: { until } }`: the window's end as an RFC 3339 time, the merge (or
   deploy) time plus the factory's window.
5. `reportProgress` `{ key, input: { activity: "Watching until <time>: <what>" } }`.
6. Post one message in this thread: what you watch, since when and until when. Then stop. Do not
   wait in this run; the hourly sweep settles the issue.
