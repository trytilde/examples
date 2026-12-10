# Tilde examples

Example agents for [Tilde](https://trytilde.ai), as one Tilde project: every folder in `agents/`
is an agent written with `defineAgent` (TypeScript) or `define_agent` (Python), and `tilde deploy`
from the root deploys them all.

| Agent | What it does | What it needs |
| --- | --- | --- |
| [`hello-world-agent`](./agents/hello-world-agent) | The smallest agent: a model and a system prompt, in its own Tilde chat. | Nothing |
| [`sales`](./agents/sales) | Qualifies an inbound lead: looks it up in your CRM, researches the company, scores the fit in code, drafts the reply and logs it. A person sends. | A CRM, such as HubSpot, and a web search tool, such as Tavily |
| [`customer-service`](./agents/customer-service) | Answers support questions from a knowledge base of skills, and hands over to a person when it is not sure. | Nothing (optional: a channel such as Slack, email or embedded chat) |
| [`software-engineer`](./agents/software-engineer) | Fixes the bugs your error tracker reports: reproduces and fixes the fault in a sandbox and opens a pull request. A person merges. | An error tracker, such as Sentry, a GitHub App that may push, a sandbox |
| [`code-review-bot`](./agents/code-review-bot) | Reviews pull requests when they open or when a comment mentions it: inline P0-P2 findings and a summary. It never approves or merges. | A GitHub App on your repositories, a sandbox |
| [`ci-triage`](./agents/ci-triage) | Explains failed CI checks: reads the failing job's log, names the cause and comments on the pull request. It never reruns or pushes. | A code host with CI, such as GitHub with GitHub Actions |
| [`pr-digest`](./agents/pr-digest) | Writes a daily digest of open pull requests: failing, waiting for review, stale, ready. It only reads. | A code host, such as GitHub |
| [`release-notes`](./agents/release-notes) | Writes release notes from the pull requests merged since the last release. A person publishes. | A code host, such as GitHub |
| [`bug-triage`](./agents/bug-triage) | Files bug reports posted in a chat channel as issues, checks for duplicates and replies with the link. | A team chat, such as Slack, and an issue tracker, such as Linear |
| [`meeting-prep`](./agents/meeting-prep) | Reads today's calendar, researches the people you meet and writes one brief per meeting. | A calendar, such as Google Calendar, and a web search tool, such as Tavily |
| [`inbox-triage`](./agents/inbox-triage) | Labels unread email and drafts replies. A person sends. | A mailbox, such as Gmail |
| [`web-monitor`](./agents/web-monitor) | Watches web pages such as competitors' pricing, explains each change and writes a weekly digest. | A web scraping tool that can watch pages, such as Firecrawl |
| [`research-assistant`](./agents/research-assistant) | Answers a research question from the web with a link for every claim, checked in code. | A web search tool, such as Tavily |
| [`data-analyst`](./agents/data-analyst) | Answers questions about your data with read-only SQL, checked in code, and shows the query. | A SQL database or warehouse, such as Postgres or Snowflake, and a sandbox |
| [`crm`](./agents/crm) | Keeps the CRM clean: logs emails and meetings, fills empty fields and lists stale deals. It never deletes. | A CRM, such as HubSpot, a mailbox and a calendar |
| [`call-analysis`](./agents/call-analysis) | Summarises each call from its transcript, logs it in the CRM and posts a short version in chat. | A call recorder, such as Gong or Granola, a CRM and a team chat |

## Framework hello worlds

One small agent per framework. Each shows every Tilde primitive once: a bundled tool, a
Tilde-hosted tool, Tilde prompts, a local skill, a Tilde-hosted skill, Tilde inference, a Tilde
sandbox, a scheduled routine and OpenTelemetry. Each needs a Parallel Search connection, which
needs no account.

| Agent | Framework | Language | Tilde hosts it |
| --- | --- | --- | --- |
| [`hello-vercel-ai`](./agents/hello-vercel-ai) | Vercel AI SDK | TypeScript | Yes |
| [`hello-mastra`](./agents/hello-mastra) | Mastra | TypeScript | Yes |
| [`hello-langchain`](./agents/hello-langchain) | LangChain | TypeScript | Yes |
| [`hello-openai-agents`](./agents/hello-openai-agents) | OpenAI Agents SDK | TypeScript | Yes |
| [`hello-pydantic-ai`](./agents/hello-pydantic-ai) | Pydantic AI | Python | Yes |
| [`hello-agno`](./agents/hello-agno) | Agno | Python | Yes |
| [`hello-crewai`](./not-hosted/hello-crewai) | CrewAI | Python | No: its bundle is about 220 MiB and the limit is 45 MiB |
| [`hello-claude-agent-sdk`](./not-hosted/hello-claude-agent-sdk) | Claude Agent SDK | TypeScript | No: it needs the Claude Code binary, about 400 MB |

The last two are in `not-hosted/`, so `tilde deploy` and `tilde build` from the root leave them
out. Read them for the wiring.

The providers named are the ones the code ships with. Any other works: connect it in Tilde, or
add its MCP server, then change the connection's `.ref(...)` line in the agent's `src/index.ts`.

The agents in the first table run `anthropic/claude-sonnet-5.5` on Tilde Cloud's managed
inference; each hello world names its model in its code. The sandbox is Tilde Cloud's own (Starter
plan and up). Every agent exports logs and traces to Tilde with no setup, and the ones with code
of their own add spans: see "See its telemetry" in each README. Each agent's README lists the setup steps the code
cannot do for you.

## Build one with your coding agent

Paste this into Claude Code, Codex or Cursor, with the folder of the agent you want:

```text
Read https://trytilde.ai/docs/new-agent-prompt.md and follow it to build and deploy a Tilde agent with me. Template: https://github.com/trytilde/examples/tree/main/agents/<folder>
```

## Layout

```
tilde.config.ts        the project: names the team its agents belong to (optional)
package.json           the workspace's tools: the Tilde CLI and TypeScript
pnpm-workspace.yaml    one workspace and one lockfile; every TypeScript agent is a package
agents/<key>/          one TypeScript agent
  src/index.ts         the agent: its model, tools, sandbox, routines and channels
  prompts/             instructions.md is its system prompt
  skills/              its skills
  package.json         its dependencies; depending on @trytilde/agent makes the folder an agent
agents/<key>/          one Python agent
  main.py              the agent, ending in `handler = serve(agent)`
  agent.py, tools.py   how it runs, and its own tools
  prompts/, skills/    as above
  pyproject.toml       its dependencies; depending on trytilde-agent makes the folder an agent
not-hosted/<key>/      agents Tilde cannot host today; the root deploy leaves them out
```

## Use it

You need Node.js 22 or newer and pnpm 10. The Python agents also need
[uv](https://docs.astral.sh/uv/).

```sh
npm install -g @trytilde/cli      # the tilde command
tilde login                       # approve this machine in the browser

git clone https://github.com/trytilde/examples.git && cd examples
pnpm install
(cd agents/hello-pydantic-ai && uv sync)   # once for each Python agent you deploy
```

Deploy one agent from its folder:

```sh
cd agents/sales
tilde deploy --dry-run            # the plan, and a link for every connection that is missing
tilde deploy                      # create the agent and run its code hosted by Tilde
```

Or all of them from the root, in one apply:

```sh
tilde deploy --dry-run
tilde deploy
```

A missing connection blocks the whole apply, so from the root every agent's connections must
exist first. Delete the folders of the agents you do not want. The root apply reads the Python
agents too, so run `uv sync` in each one first, or delete its folder.

Talk to a deployed agent in the terminal (`tilde chat` alone lists your agents), or in its
Tilde chat:

```sh
tilde chat "Sales"
```

Check your changes without contacting Tilde:

```sh
pnpm -r exec tsc --noEmit                 # type-check every agent
tilde build                               # what a deploy would publish, into tilde-build/
```

## Add an agent

Copy `agents/hello-world-agent` to `agents/<key>`, then set `name` in its `package.json` and
`key` and `name` in its `src/index.ts`. Run `pnpm install`.

## Licence

MIT: see [LICENSE](./LICENSE).
