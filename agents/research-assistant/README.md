# Research assistant

Answers a research question from the web, with a link for every claim. It answers from pages it read, never from what the model recalls.

Ask it a question in chat. It will:

1. Plan a few searches and run them.
2. Read the best pages in full.
3. Check its draft with `sourceCheck`: every claim needs a link, from at least two sites.
4. Send a short report: the answer, the findings, where sources disagree, what it could not find.

## Needs

| | |
|---|---|
| A web search tool, such as Tavily | The code uses a Tavily connection named `tavily` |

Any other provider works. Connect it in Tilde, or add its MCP server. Then change the connection's `.ref(...)` line in `src/index.ts`, and the tool names beside it to the ones your provider offers.

`tilde deploy --dry-run` links to any connection you are missing.

## Build it with your coding agent

Paste this into Claude Code, Codex or Cursor:

```text
Read https://trytilde.ai/docs/new-agent-prompt.md and follow it to build and deploy a Tilde agent with me. Template: https://github.com/trytilde/examples/tree/main/agents/research-assistant
```

## Run

After `pnpm install` at the repo root:

```sh
tilde deploy --dry-run   # show the plan
tilde deploy
```

Then try it:

```sh
tilde agent test research-assistant "What changed in the EU AI Act obligations for general-purpose models this year? Give dates."
```

## See its telemetry

Tilde exports the agent's logs and traces with no setup.

```sh
tilde traces search research-assistant --since 1h
tilde logs search research-assistant --since 1h
```

Each `sourceCheck` call is a `sourceCheck` span with `sources.claims`, `sources.unsourced` and `sources.distinct_sites`.

## Change

- The report's format and the sites you trust: `skills/report-format/SKILL.md`
- How strict the source check is: `sourceCheck` in `src/index.ts`
