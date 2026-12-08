// connections.ts as a tailored factory has it, every optional connection named: the tests put it
// in place of the template's own (./../../lake.ts `tailored`).
import { aws, connection, github, linear, sentry, slack } from "@trytilde/iac";

export const git = github.ref("acme", { type: "github_app" });
export const linearTracker: ReturnType<typeof linear.ref> | null = linear.ref("acme");
export const sentryMonitor: ReturnType<typeof sentry.ref> | null = sentry.ref("acme");
export const awsMonitor: ReturnType<typeof aws.ref> | null = aws.ref("acme-prod");
export const chatChannel: ReturnType<typeof slack.ref> | ReturnType<typeof connection.ref> | null = slack.ref("acme");

export const factoryOntology = connection.ref("tilde_ontology/factory-production");
export const managedInference = connection.ref("tilde/inference");
export const tildeSandbox = connection.ref("tilde_sandbox/sandbox");
