// The software factory's ontology: the issues arriving from trackers and from people, the
// incidents monitoring reports, the lifecycle each issue goes through and the agents' runs on
// it, the pull requests, checks and reviews that carry the work, and the settings that say how
// work starts. A customer's facts are data the factory keeps (factory.ts: its repositories, how its
// trackers read, how work starts), never code here. ./spaces shows it; ../../agents/* act on it.
//
//   lifecycle.ts       the states, stages, results and the start rule, as plain data and functions
//   defaults.ts        the settings a new factory starts with (start rules, tracker mappings)
//   connections.ts     the connections each environment binds (../../tilde.config.ts)
//   sources/           one module per provider (GitHub, Linear, Sentry, CloudWatch, Tilde), the
//                      shapes they answer in, where monitoring is polled and the settings' defaults
//   catalog.ts         Thread
//   factory.ts         Factory view: the factory's settings (repositories, start rules, tracker
//                      mappings) and the issues made in Tilde
//   issue.ts           Issue view: the lifecycle, stage runs, references
//   incident.ts        Incident view: triage of what monitoring reports
//   pull-request.ts    PullRequest view: pull requests, checks, the Reviewer's reviews and findings
//   requests.ts        StageRequest: the stages whose agent should start, which the signal carries
//   grids.ts           the tables behind the spaces: board, threads, pull requests
//   grid.ts            the grids' search, status, sort, facets and keyset cursors
//   reads.ts           view-less reads for the spaces and the agents
//   realtime.ts        realtime views keeping each space live
//   policies.ts        Cedar
import { ontology } from "@trytilde/ontology";
import { Thread, ThreadView } from "./catalog.ts";
import { ConversationLine, Factory, factoryActions, FactoryView, NativeIssue, Repository, StageSettings, TrackerMapping } from "./factory.ts";
import { gridModels } from "./grids.ts";
import { Incident, incidentActions, IncidentView } from "./incident.ts";
import { Issue, issueActions, IssueView, Reference, StageRun } from "./issue.ts";
import { policies } from "./policies.ts";
import { Check, Finding, PullRequest, pullRequestActions, pullRequestReads, PullRequestView, Review } from "./pull-request.ts";
import { lakeReads } from "./reads.ts";
import { liveViews } from "./realtime.ts";
import { StageRequest } from "./requests.ts";
import { connections } from "./connections.ts";
import { sources } from "./sources/index.ts";

// The entry `tilde deploy` evaluates: the SDK reads the default export of ontology.ts.
export default ontology({
  // PostgreSQL is the only store: every SQL text here is Postgres's.
  storage: "postgres",
  models: gridModels,
  objects: [Thread, Factory, StageSettings, TrackerMapping, Repository, NativeIssue, ConversationLine, Issue, StageRun, Reference, Incident, PullRequest, Check, Review, Finding, StageRequest],
  views: [FactoryView, IssueView, IncidentView, PullRequestView, ThreadView],
  reads: [...pullRequestReads, ...lakeReads],
  actions: [...factoryActions, ...issueActions, ...incidentActions, ...pullRequestActions],
  realtime: liveViews,
  policies,
  connections,
  sources,
});
