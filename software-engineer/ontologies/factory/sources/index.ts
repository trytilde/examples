// Every provider the factory reads, by what it provides. Adding one (GitLab, Jira, Datadog...)
// is a module beside these with models in the shapes of ./shapes.ts, a connection in ../connections.ts and a
// line here; issue.ts, incident.ts and requests.ts read these lists, never a provider.
import { aws, cloudwatchIncidents } from "./cloudwatch.ts";
import { github, githubIssues, githubLabelEvents } from "./github.ts";
import { linear, linearHooks, linearIssues, linearLabelEvents } from "./linear.ts";
import { sentry, sentryHooks, sentryIncidents } from "./sentry.ts";
import { reference } from "./reference.ts";
import { tildeEvents } from "./tilde.ts";

/** Issue trackers: each tracker's issues, and who added which label to them. */
export const trackers = [
  { issues: githubIssues, labelEvents: githubLabelEvents },
  { issues: linearIssues, labelEvents: linearLabelEvents },
];

/** Monitoring: each provider's incidents. */
export const monitors = [sentryIncidents, cloudwatchIncidents];

export const sources = [github, linear, linearHooks, sentry, sentryHooks, aws, tildeEvents, reference];
