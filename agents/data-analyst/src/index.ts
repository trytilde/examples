/**
 * A data analyst in one file: what Tilde's registry holds for it and how it runs. The folder is
 * the agent: `prompts/instructions.md` is its system prompt and `skills/` its skills.
 *
 * It answers questions about your data in chat. It reads the schema, writes one SQL query, checks
 * it with `checkQuery`, runs it and answers with a small table and the query. For arithmetic on
 * the result it uses a sandbox. It never writes to the database.
 *
 * Connections are referenced, never created: `tilde deploy --dry-run` lists a missing one with a
 * link that creates it. Rename the reference below to your own connection's name.
 */
import { SpanStatusCode, trace } from "@opentelemetry/api";
import { defineAgent, serve, tool } from "@trytilde/agent";
import { sandbox, type Routine } from "@trytilde/iac";
import { connection, postgres } from "@trytilde/iac/connections";
import { z } from "zod";

/** OpenTelemetry: Tilde exports the agent's traces and logs with no setup. This names its own spans. */
const tracer = trace.getTracer("data-analyst");

/** The database: PostgreSQL, connected in Tilde as `postgres/warehouse`. */
const warehouse = postgres.ref("warehouse");

/** Statements that change data or structure. A query that holds one is refused. */
const WRITES = /\b(insert|update|delete|merge|drop|alter|create|truncate|grant|revoke|copy|call|vacuum)\b/i;

/**
 * The read-only rule is code, so the model cannot talk itself past it. It is a check, not a
 * lock: give the connection a database role that can only read, too.
 */
const checkQuery = tool({
  name: "checkQuery",
  description:
    "Check a SQL query before you run it. Call it for every query. Run the query only when it returns ok, and run exactly the SQL it returns.",
  summary: "Checked the query",
  input: z.object({ sql: z.string().min(1).describe("One SQL statement") }),
  execute: ({ sql }) =>
    // A span per check, so a trace shows every refused query. The SQL itself stays out of it.
    tracer.startActiveSpan("checkQuery", (span) => {
      try {
        const text = sql.trim().replace(/;+\s*$/, "");
        const problems: string[] = [];
        if (text.includes(";")) problems.push("More than one statement.");
        if (!/^(select|with)\b/i.test(text)) problems.push("It must start with SELECT or WITH.");
        if (WRITES.test(text)) problems.push("It holds a word that changes data or structure.");
        span.setAttributes({ "query.ok": problems.length === 0, "query.problems": problems.length });
        if (problems.length > 0) return { ok: false, problems };
        // A cap on rows, unless the query already sets one.
        return { ok: true, sql: /\blimit\s+\d+/i.test(text) ? text : `${text}\nLIMIT 1000` };
      } catch (error) {
        span.recordException(error as Error);
        span.setStatus({ code: SpanStatusCode.ERROR });
        throw error;
      } finally {
        span.end();
      }
    }),
});

/**
 * Where it does arithmetic on a result: one Linux machine per conversation, with Python. It has
 * no connection of its own, so it cannot reach the database; the agent passes it rows.
 */
const workspace = sandbox({
  name: "data-analyst",
  connection: connection.ref("tilde_sandbox/sandbox"),
  template: "debian-python",
  reuse: "thread",
  timings: { sleepAfterSeconds: 300, terminateAfterSeconds: 3600 },
});

/**
 * Cron is UTC: Mondays at 07:00.
 *
 * Created disabled: turn it on in Tilde, or add `enabled: true` here to have the deploy turn it on.
 */
const weeklyMetrics: Routine = {
  name: "Weekly metrics",
  cron: "0 7 * * 1",
  threadTitle: "Weekly metrics",
  prompt: "Write the weekly metrics digest: every metric in the `metrics` skill, for last week against the week before.",
};

export const agent = defineAgent({
  key: "data-analyst",
  name: "Data Analyst",
  description: "Answers questions about your data with read-only SQL and shows the query.",
  model: "anthropic/claude-sonnet-5.5",
  // Its own Tilde chat, open to the team. Without this the chat is private and nobody can test it.
  channels: [{ access: "public" }],
  maxSteps: 40,
  capabilities: { threadRead: true, toolsInvoke: "all" },
  concurrency: "queue",
  tools: [
    checkQuery,
    // Built-in PostgreSQL tools. TypeScript checks the names: a typo does not compile.
    // Reads only: `query` runs in a read-only transaction. No insert, update, delete or DDL tool.
    warehouse.tools("list_tables", "describe_table", "query"),
  ],
  // Gives it the sandbox tools: exec, read_file, write_file and the rest.
  sandbox: workspace,
  routines: [weeklyMetrics],
});
export const handler = serve(agent);
