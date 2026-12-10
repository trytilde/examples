# Hello LangChain

A small agent built with LangChain's `createAgent` (LangGraph underneath) and hosted by Tilde. It says hello, rolls dice, searches the web and runs code in a sandbox. It shows each Tilde primitive once, so copy the part you need.

**Needs:** a Parallel Search connection, which needs no account. The Tilde sandbox is on the Starter plan and up.

## What it shows

| Primitive | Where |
|---|---|
| Bundled tool | `roll_dice` in `src/tools.ts` (line 11), given to the agent as `bundled` in `src/agent.ts` (line 45) |
| Tilde-hosted tool | `tools` in `src/index.ts` (line 46): every Parallel Search tool |
| Tilde prompts | `prompts/instructions.md` and `prompts/today.md`, rendered in `src/agent.ts` (line 55) and set on each model call by the `instructions` middleware (line 26) |
| Local skill | `skills/greetings/SKILL.md`, delivered by `tildeMiddleware` in `src/agent.ts` (line 45) |
| Tilde-hosted skill | No code. See [Add a Tilde-hosted skill](#add-a-tilde-hosted-skill) |
| Tilde inference | `MODEL` and `inference("default")` in `src/agent.ts` (lines 19 and 22), `model` in `src/index.ts` (line 41) |
| Tilde sandbox | `workspace` in `src/index.ts` (line 19) |
| Scheduled routine | `morningHello` in `src/index.ts` (line 29) |
| OpenTelemetry | The `respond` span in `src/agent.ts` (line 52), `dice.total` in `src/tools.ts` (line 17) |

The agent is a plain `createAgent` agent. `tildeMiddleware` from `@trytilde/sdk-langchain-node` adds Tilde's tools and skills to each model call, and `tildeLangChain(ctx)` on `invoke` tells it which invocation is running.

## Set up

Create the search connection once:

```sh
tilde tool-connections start --provider parallel-search --type public --name search --team <team>
```

## Run

After `pnpm install` at the repo root:

```sh
tilde deploy --dry-run   # show the plan
tilde deploy
tilde chat "Hello LangChain"
```

The routine is created disabled. Turn it on in Tilde, or add `enabled: true` to `morningHello` in `src/index.ts` and deploy again.

## Add a Tilde-hosted skill

A skill group assigned to the agent in Tilde reaches it on its next invocation. The code does not change.

```sh
tilde skills catalog                                   # ready-made groups
tilde skills enable-catalog <group> --team <team>
tilde skills assign hello-langchain <source-id>
```

## See its telemetry

Tilde exports the agent's logs and traces with no setup.

```sh
tilde traces search hello-langchain --since 1h
tilde logs search hello-langchain --since 1h
```

Each trace holds the `respond` span and Tilde's own spans for model and tool calls, with `dice.total` on a `roll_dice` call. LangChain emits no OpenTelemetry spans of its own.

## Change

- What it says: `prompts/instructions.md` and `prompts/today.md`
- How it greets: `skills/greetings/SKILL.md`
- The model: `MODEL` in `src/agent.ts`
- Its own tools: `src/tools.ts`
- The step limit: `recursionLimit` in `src/agent.ts`
