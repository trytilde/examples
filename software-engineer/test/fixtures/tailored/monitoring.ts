// ontologies/factory/sources/monitoring.ts as a tailored factory has it: Sentry and CloudWatch
// polled (./../../lake.ts `tailored`).
export const sentryPolling: { organization: string; projects: string[]; baseUrl?: string } | null = { organization: "acme", projects: ["acme-api", "acme-web"] };
export const cloudwatchPolling: { region: string } | null = { region: "eu-west-1" };
