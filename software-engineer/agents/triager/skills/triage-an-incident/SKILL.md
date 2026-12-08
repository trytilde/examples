---
name: triage-an-incident
description: How to work out what an incident is, attach it to an existing or newly filed tracker issue, or dismiss it, ending with attachIncident or dismissIncident.
---

# Triage an incident

The brief names the incident: a Sentry issue (`key` its short id, `detail` the culprit, `scope`
the Sentry project) or a CloudWatch alarm (`key` its name, `detail` the alarm's reason). Report
progress with `reportIncidentProgress` `{ key, input: { activity } }`.

## 1. What is it

- Sentry: `sentry_get_issue_details`, `sentry_get_event_stacktrace` and
  `sentry_get_issue_breadcrumbs` for the latest event; `sentry_search_issue_events` to see
  whether it is one user, one release or everyone. Note the release it first appeared in.
- CloudWatch: `aws_call_aws` to describe the alarm, its metric over the last day and its history
  (`cloudwatch describe-alarms`, `get-metric-statistics`, `describe-alarm-history`). Is it still
  in ALARM, flapping, or back to OK?
- Either: the repository (the brief's `repository` when the factory's settings map it, else find the
  code from the stack frames or the service's name) and what changed there around `firstSeen`
  (`github_list_pull_requests` state closed, `github_compare_refs`).

## 2. Is it already known

- `findIncidents` `{ repository, since: "<a week before firstSeen>" }`: the same failure under
  another key, or an alarm and a Sentry issue that are one event. Note the related ones.
- `findIssues` with the error's words, the alarm's name and the component: an open issue that is
  this failure, or the issue of a change that could have caused it.

## 3. Decide

**Attach to an existing issue** when one is this failure: `attachIncident`
`{ key, input: { issue: "<the issue's id>", primary: false, note } }`, and comment on the
tracker issue with the incident's link and what is new (frequency, a stack trace, a release).

**File a tracker issue** when it is a defect or a condition that needs work and no issue covers
it. File it with `github_create_issue` in the repository the failure belongs to (you can comment
on Linear issues, but you cannot create them):

- Title: the failure in plain words and where, not the exception's class alone.
- Body: what happens and since when, how often and for whom, the stack trace's relevant frames or
  the alarm's metric and threshold, the release or pull request it started with if known, and the
  incident's link. End with what is unknown.
- Labels: the tracker's bug label if it has one.

Then `attachIncident` with `issue` as `github:<owner>/<repo>#<number>` from the tool's answer,
and `primary: true`. You can attach before the
factory has seen the new issue. The related incidents of step 2 that have no issue yet belong
to the same one: call `attachIncident` on each of their keys too, with `primary: false`. The new issue arrives in Intake and is triaged like any other, with this incident
on it.

**Dismiss** when it needs no work: a known flapping alarm, a client-side error outside the
organization's control, a duplicate key of an incident already attached and resolved, an
incident whose cause was already fixed and merged (name the pull request). `dismissIncident`
`{ key, input: { note } }` with the evidence. When in doubt between dismissing and filing, file.

`note` (Markdown) is what the next reader needs: what the incident is, the evidence, what you
attached it to and why.
