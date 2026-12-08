// The shapes every provider module of a kind answers in, so the factory's own models (issue.ts,
// incident.ts, requests.ts) read providers without knowing them. Adding a provider is a module
// with models in these shapes, listed in ./index.ts.
import { t } from "../lib.ts";

/** One tracker issue. `issue_key` is `<source>:<the tracker's key>`. */
export const trackerIssueColumns = {
  issue_key: t.string(),
  source: t.string(),
  external_key: t.string(),
  /** The tracker's own id of the issue, for writing back to it. */
  tracker_id: t.string().optional(),
  title: t.string(),
  description: t.string().optional(),
  url: t.string().optional(),
  /** `owner/name`, where the tracker ties an issue to a repository. */
  repository: t.string().optional(),
  /** The reporter's handle at the tracker, lower case: what a stage's allowed identities name. */
  reporter: t.string().optional(),
  reporter_name: t.string().optional(),
  labels: t.array(t.string()),
  /** The type and severity the labels say (the factory's tracker mappings, ./mappings.ts), and the label that said the type. */
  type: t.string().optional(),
  type_label: t.string().optional(),
  severity: t.string().optional(),
  /** Where the tracker's own state puts the issue in the lifecycle. */
  source_state: t.string(),
  created_at: t.timestamp(),
  updated_at: t.timestamp(),
};
export const trackerIssueNames = Object.keys(trackerIssueColumns).join(", ");

/** A label added to an issue, and by whom (lower-case handle), where the tracker says. */
export const labelEventColumns = {
  event_key: t.string(),
  issue_key: t.string(),
  label: t.string(),
  actor: t.string().optional(),
  at: t.timestamp(),
};
export const labelEventNames = 'event_key, issue_key, label, actor, "at"';

/** One incident a monitoring provider reports. `incident_key` is `<source>:<the provider's id>`. */
export const incidentColumns = {
  incident_key: t.string(),
  source: t.string(),
  external_key: t.string(),
  title: t.string(),
  /** Where it happens: a culprit, an alarm's reason. */
  detail: t.string().optional(),
  url: t.string().optional(),
  /** The provider's own grouping: a Sentry project, an alarm name. */
  scope: t.string(),
  repository: t.string().optional(),
  severity: t.string(),
  /** `firing` (an alarm in ALARM), `unresolved` or `resolved`. */
  source_state: t.string(),
  events: t.int().optional(),
  users: t.int().optional(),
  first_seen: t.timestamp(),
  last_seen: t.timestamp(),
};
export const incidentNames = Object.keys(incidentColumns).join(", ");
