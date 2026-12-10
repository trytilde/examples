# Hello OpenAI Agents

A small agent built with the [OpenAI Agents SDK](https://openai.github.io/openai-agents-js/) and hosted by Tilde. It says hello, rolls dice, searches the web and runs code in a sandbox. It shows each Tilde primitive once, so you can copy the part you need.

**Needs:** a Parallel Search connection, which needs no account. The Tilde sandbox is on the Starter plan and up.

## What it shows

| Primitive | Where |
| --- | --- |
| Bundled tool | `roll_dice` in `src/tools.ts`, passed to the adapter as `bundled` in `src/agent.ts` |
| Tilde-hosted tool | `tools` in `src/index.ts`: every Parallel Search tool |
| Tilde prompts | `prompts/instructions.md` and `prompts/today.md`, rendered in `respond` in `src/agent.ts` |
| Local skill | `skills/greetings/SKILL.md` |
| Tilde-hosted skill | No code. See "Add a Tilde-hosted skill" below |
| Tilde inference | `MODEL` and `inference("default")` in `src/agent.ts`, `model` in `src/index.ts` |
| Tilde sandbox | `workspace` in `src/index.ts` |
| Scheduled routine | `morningHello` in `src/index.ts` |
| OpenTelemetry | The `respond` span in `src/agent.ts` and the `roll_dice` span in `src/tools.ts` |

The adapter, `@trytilde/sdk-openai-agents-node`, gives each run a copy of the agent with the channel's reply tools, the Tilde tools and the skills. The agent has no shell tool, so skills reach it as the `list_skills` and `read_skill` tools.

## Set up

```sh
tilde tool-connections start --provider parallel-search --type public --name search --team <team>
```

## Run

After `pnpm install` at the repo root:

```sh
tilde deploy --dry-run
tilde deploy
tilde chat "Hello OpenAI Agents"
```

Say hello, ask it to roll three dice, or ask it something that needs a web search.

## Add a Tilde-hosted skill

```sh
tilde skills catalog                                   # ready-made groups
tilde skills enable-catalog <group> --team <team>
tilde skills assign hello-openai-agents <source-id>
```

The agent sees the new skills on its next run. No deploy is needed.

## See its telemetry

Tilde exports the agent's logs and traces with no setup.

```sh
tilde traces search hello-openai-agents --since 1h
tilde logs search hello-openai-agents --since 1h
```

The OpenAI Agents SDK's own tracing sends data to OpenAI, so `src/agent.ts` turns it off.

## Change

- What it says: `prompts/instructions.md`
- What it is told on each run: `prompts/today.md`
- How it greets: `skills/greetings/SKILL.md`
- The model: `MODEL` in `src/agent.ts`
- Its own tools: `src/tools.ts`
- When the routine runs: `morningHello` in `src/index.ts`
