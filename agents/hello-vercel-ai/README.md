# Hello Vercel AI

A small agent built with the Vercel AI SDK and hosted by Tilde. It says hello, rolls dice, searches the web and runs code in a sandbox. It shows each Tilde primitive once, so copy the part you need.

**Needs:** a Parallel Search connection, which needs no account. The Tilde sandbox is on the Starter plan and up.

## What it shows

| Primitive | Where |
|---|---|
| Bundled tool | `roll_dice` in `src/tools.ts` (line 9), given to the run as `bundled` in `src/agent.ts` |
| Tilde-hosted tool | `tools` in `src/index.ts` (line 44): every Parallel Search tool |
| Tilde prompts | `prompts/instructions.md` and `prompts/today.md`, rendered in `src/agent.ts` (line 22) |
| Local skill | `skills/greetings/SKILL.md`, delivered by `prepareTildeCall` in `src/agent.ts` (line 35) |
| Tilde-hosted skill | No code. See [Add a Tilde-hosted skill](#add-a-tilde-hosted-skill) |
| Tilde inference | `MODEL` and `inference("default")` in `src/agent.ts` (line 15), `model` in `src/index.ts` (line 40) |
| Tilde sandbox | `workspace` in `src/index.ts` (line 17) |
| Scheduled routine | `morningHello` in `src/index.ts` (line 27) |
| OpenTelemetry | The `respond` span and `experimental_telemetry` in `src/agent.ts` (lines 19 and 45), `dice.total` in `src/tools.ts` (line 23) |

The run is a plain `generateText` call. `prepareTildeCall` from `@trytilde/sdk-vercel-ai-node` adds Tilde's tools and skills to it.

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
tilde chat "Hello Vercel AI"
```

The routine is created disabled. Turn it on in Tilde, or add `enabled: true` to `morningHello` in `src/index.ts` and deploy again.

## Add a Tilde-hosted skill

A skill group assigned to the agent in Tilde reaches it on its next invocation. The code does not change.

```sh
tilde skills catalog                                   # ready-made groups
tilde skills enable-catalog <group> --team <team>
tilde skills assign hello-vercel-ai <source-id>
```

## See its telemetry

Tilde exports the agent's logs and traces with no setup.

```sh
tilde traces search hello-vercel-ai --since 1h
tilde logs search hello-vercel-ai --since 1h
```

Each trace holds the `respond` span, the AI SDK's spans for model and tool calls, and `dice.total` on a `roll_dice` call.

## Change

- What it says: `prompts/instructions.md` and `prompts/today.md`
- How it greets: `skills/greetings/SKILL.md`
- The model: `MODEL` in `src/agent.ts`
- Its own tools: `src/tools.ts`
- The step limit: `stopWhen` in `src/agent.ts`
