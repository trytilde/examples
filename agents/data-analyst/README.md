# Data analyst

Answers questions about your data in chat. It runs read-only SQL, shows the query and never writes to the database.

Ask it a question. It will:

1. Read the schema of the tables it needs.
2. Write one query and check it with `checkQuery`: one statement, `SELECT` only, a row limit.
3. Run it, and do any arithmetic on the result in a sandbox with Python.
4. Answer with the number, a small table, the time range and the SQL.

## Needs

| | |
|---|---|
| A SQL database or data warehouse, such as Postgres, Snowflake or BigQuery | The code uses a PostgreSQL connection named `warehouse` |
| A sandbox | The code uses Tilde Cloud's sandbox with the `debian-python` image (Starter plan and up) |

Any other provider works. Connect it in Tilde, or add its MCP server. Then change the connection's `.ref(...)` line in `src/index.ts`, and the tool names beside it to the ones your provider offers. Snowflake and BigQuery are in the catalog too: use `snowflake.ref(...)` or `bigquery.ref(...)`.

`tilde deploy --dry-run` links to any connection you are missing.

## Build it with your coding agent

Paste this into Claude Code, Codex or Cursor:

```text
Read https://trytilde.ai/docs/new-agent-prompt.md and follow it to build and deploy a Tilde agent with me. Template: https://github.com/trytilde/examples/tree/main/agents/data-analyst
```

## Set up

Do these once.

1. **Give the connection a read-only role.** `checkQuery` refuses writes, but a database role that can only read is the real lock.
2. **Define your metrics.** Replace `skills/metrics/SKILL.md` with your own definitions and tables.
3. **Turn the routine on**: `tilde agent routines data-analyst`, then `tilde agent update-routine <routine-id> --enabled true`.

## Run

After `pnpm install` at the repo root:

```sh
tilde deploy --dry-run   # show the plan
tilde deploy
```

Then try it:

```sh
tilde agent test data-analyst "How many users signed up last week, by day?"
```

## See its telemetry

Tilde exports the agent's logs and traces with no setup.

```sh
tilde traces search data-analyst --since 1h
tilde logs search data-analyst --since 1h
```

Each `checkQuery` call is a `checkQuery` span with `query.ok` and `query.problems`.

## Change

- Your metric definitions and the weekly digest: `skills/metrics/SKILL.md`
- What `checkQuery` refuses and the row limit: `checkQuery` in `src/index.ts`
- Where people ask: add a Slack channel to the agent
