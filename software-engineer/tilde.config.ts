/**
 * This factory's Tilde project: everything it creates on Tilde. `tilde deploy` (task deploy)
 * creates the ontology project `factory` and its environment when the organization has none,
 * builds the ontology and its spaces from `ontologies/factory/`, binds the environment's
 * connections, rolls the version out, then applies the agents (their tools, inference, sandboxes,
 * routines and channels) and publishes each one's code to run hosted by Tilde.
 *
 * Deployment configuration lives with what it configures: the connections in connections.ts, each
 * agent's tools, model, sandbox and routines in agents/<key>/tilde.config.ts, the ontology's
 * pipelines in ontologies/factory/. What a team tunes while the factory runs (its repositories,
 * how work starts, how its trackers read) is the ontology's data, changed in the Settings space
 * with no deploy. Connections are referenced, never created; a missing one
 * is listed by `tilde deploy --dry-run` with a link. An optional connection left null in
 * connections.ts is not bound, and its pipelines wait.
 */
import { defineProject, ontology } from "@trytilde/iac";
import { agent as ash } from "./agents/ash/tilde.config.ts";
import { agent as engineer } from "./agents/engineer/tilde.config.ts";
import { agent as monitor } from "./agents/monitor/tilde.config.ts";
import { agent as planner } from "./agents/planner/tilde.config.ts";
import { agent as reviewer } from "./agents/reviewer/tilde.config.ts";
import { agent as triager } from "./agents/triager/tilde.config.ts";
import { awsMonitor, git, linearTracker, sentryMonitor } from "./connections.ts";
import type { connections as ontologyConnections } from "./ontologies/factory/connections.ts";

export const project = defineProject({
  agents: [ash, triager, planner, engineer, reviewer, monitor],
  ontologies: {
    factory: ontology<typeof ontologyConnections>({
      environments: {
        production: {
          connections: {
            github: git,
            ...(linearTracker ? { linear: linearTracker } : {}),
            ...(sentryMonitor ? { sentry: sentryMonitor } : {}),
            ...(awsMonitor ? { aws: awsMonitor } : {}),
          },
          // The board is opened through Tilde's Live service, which serves live environments.
          live: true,
        },
      },
    }),
  },
});
