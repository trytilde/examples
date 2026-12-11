import { SpanStatusCode, trace } from "@opentelemetry/api";
import { defineAgent, serve, tool } from "@trytilde/agent";
import { tavily } from "@trytilde/iac/connections";
import { z } from "zod";

const web = tavily.ref("tavily");

/** OpenTelemetry: Tilde exports the agent's traces and logs with no setup. This names its own spans. */
const tracer = trace.getTracer("research-assistant");

const sourceCheck = tool({
  name: "sourceCheck",
  description: "Check a draft report before you send it. Pass every claim with the URL it comes from. Fix what it reports, then send.",
  summary: "Checked the sources",
  input: z.object({
    claims: z.array(z.object({ claim: z.string(), url: z.string().nullable() })).min(1),
  }),
  execute: ({ claims }) =>
    // A span per check. A URL that does not parse throws, and the span records it.
    tracer.startActiveSpan("sourceCheck", (span) => {
      try {
        const unsourced = claims.filter((item) => !item.url).map((item) => item.claim);
        const hosts = new Set(claims.flatMap((item) => (item.url ? [new URL(item.url).hostname] : [])));
        span.setAttributes({ "sources.claims": claims.length, "sources.unsourced": unsourced.length, "sources.distinct_sites": hosts.size });
        return {
          ok: unsourced.length === 0 && hosts.size >= 2,
          unsourced,
          distinctSites: hosts.size,
          advice: hosts.size < 2 ? "Find a second, independent site." : undefined,
        };
      } catch (error) {
        span.recordException(error as Error);
        span.setStatus({ code: SpanStatusCode.ERROR });
        throw error;
      } finally {
        span.end();
      }
    }),
});

export const agent = defineAgent({
  key: "research-assistant",
  name: "Research Assistant",
  description: "Answers research questions from the web, with a source for every claim.",
  model: "anthropic/claude-sonnet-5.5",
  // Its own Tilde chat, open to the team. Without this the chat is private and nobody can test it.
  channels: [{ access: "public" }],
  maxSteps: 40,
  capabilities: { threadRead: true, toolsInvoke: "all" },
  // A follow-up question waits for the report in progress.
  concurrency: "queue",
  tools: [sourceCheck, web.tools("search", "extract")],
});
export const handler = serve(agent);
