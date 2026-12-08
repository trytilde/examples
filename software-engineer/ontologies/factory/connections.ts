// The third-party accounts the factory works with, as the ontology's connections. Each
// environment binds them to the organization's Tilde connections (../../tilde.config.ts, by the
// references in ../../connections.ts); the pipelines poll and take webhooks through them and
// handlers send requests through them without ever seeing a credential.
//
// - github: required. The git forge, and GitHub Issues with it: pull requests, reviews, checks
//   and issues arrive on the GitHub App's webhook.
// - linear, sentry, aws: optional. An environment deploys with any of them unbound: the
//   pipelines naming an unbound connection are left out (their models run on no rows) and start
//   with the first deploy after it is bound.
//
// The names are the environment's bindings: renaming one unbinds it.
import type { Connections } from "@trytilde/ontology";

export const connections = {
  github: { provider: "github" },
  linear: { provider: "linear", optional: true },
  sentry: { provider: "sentry", optional: true },
  aws: { provider: "aws", optional: true },
} satisfies Connections;
