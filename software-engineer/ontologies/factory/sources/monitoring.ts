// Where the factory's monitoring is polled: deploy-time settings of the Sentry and CloudWatch
// pipelines, so a change here takes a deploy. Null until the provider is connected (tilde.config.ts
// binds the connection): its streams are idle webhooks nothing delivers to, so the models have
// their tables. Which repository an incident belongs to is the factory's data (each Repository's
// Sentry projects and alarm prefixes), changed with no deploy.

/** The Sentry organization's slug, the projects to poll, and its host when it is not sentry.io. */
export const sentryPolling: { organization: string; projects: string[]; baseUrl?: string } | null = null;

/** The AWS region whose CloudWatch alarms are polled. */
export const cloudwatchPolling: { region: string } | null = null;
