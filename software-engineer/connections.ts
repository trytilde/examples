/**
 * The Tilde connections this project uses, as typed references: the organization's own (made in
 * Tilde, never here: a missing one is listed by `tilde deploy --dry-run` with a link) and the ones
 * Tilde gives every team. A reference's `.tools(...)` is checked against its provider's catalog.
 *
 * Git is required and carries GitHub Issues. The others are optional: null leaves the ontology's
 * connection unbound (tilde.config.ts), its pipelines idle and the agents without its tools;
 * naming the connection here and deploying again starts them. A slug is `<provider>/<name>`.
 */
import { aws, connection, github, linear, sentry, slack } from "@trytilde/iac";

/** The git forge, GitHub Issues with it. */
export const git = github.ref("github", { type: "github_app" });
export const linearTracker: ReturnType<typeof linear.ref> | null = null;
export const sentryMonitor: ReturnType<typeof sentry.ref> | null = null;
export const awsMonitor: ReturnType<typeof aws.ref> | null = null;
/** Where Ash also answers, beside its own Tilde chat: the team's Slack (`slack.ref(name)`) or Google Chat (`connection.ref("google_chat/<name>")`). Null: Tilde's chat only. */
export const chatChannel: ReturnType<typeof slack.ref> | ReturnType<typeof connection.ref> | null = null;

/**
 * This factory's ontology environment, by its own connection: Tilde makes one with every
 * environment, named `tilde_ontology/<ontology>-<environment>` (tilde.config.ts: `factory`,
 * `production`). The agents' ontology tools, and the signals that start them.
 */
export const factoryOntology = connection.ref("tilde_ontology/factory-production");
/** Tilde's managed inference: Vercel AI Gateway's models behind one connection every team has, paid from the organization's credits. */
export const managedInference = connection.ref("tilde/inference");
/** The team's managed Tilde sandbox. */
export const tildeSandbox = connection.ref("tilde_sandbox/sandbox");
