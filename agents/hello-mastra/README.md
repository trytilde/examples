# Hello Mastra

A small [Mastra](https://mastra.ai) agent hosted by Tilde. It says hello, rolls dice, searches the web and runs code in a sandbox. It shows each Tilde primitive once, so you can copy the part you need.

**Needs:** a Parallel Search connection (it needs no account). The Tilde sandbox is on the Starter plan and up.

## What it shows

| Primitive | Where |
| --- | --- |
| Bundled tool | `roll_dice` in `src/tools.ts`, passed to Mastra with `tildeMastra(ctx, { bundled })` in `src/agent.ts` |
| Tilde-hosted tool | `tools` in `src/index.ts` (every Parallel Search tool) |
| Tilde prompts | `prompts/instructions.md` and `prompts/today.md`, rendered in `respond` in `src/agent.ts` |
| Local skill | `skills/greetings/SKILL.md`, loaded by `tildeMastraSkills` in `src/agent.ts` |
| Tilde-hosted skill | No code: the same `tildeMastraSkills` line. See below |
| Tilde inference | `MODEL` and `inference("default")` in `src/agent.ts`, `model` in `src/index.ts` |
| Tilde sandbox | `workspace` in `src/index.ts` |
| Scheduled routine | `morningHello` in `src/index.ts` |
| OpenTelemetry | The `respond` span in `src/agent.ts` and `dice.total` in `src/tools.ts` |

## Set up

```sh
tilde tool-connections start --provider parallel-search --type public --name search --team <team>
```

## Run

After `pnpm install` at the repo root, from this folder:

```sh
tilde deploy --dry-run
tilde deploy
tilde chat "Hello Mastra"
```

## Add a Tilde-hosted skill

```sh
tilde skills catalog                                   # ready-made groups
tilde skills enable-catalog <group> --team <team>
tilde skills assign hello-mastra <source-id>
```

The agent has the skill on its next invocation. No deploy is needed.

## See its telemetry

```sh
tilde traces search hello-mastra --since 1h
tilde logs search hello-mastra --since 1h
```

## Change

- What it says: `prompts/instructions.md`
- What it is told on each run: `prompts/today.md`
- How it greets: `skills/greetings/SKILL.md`
- The model: `MODEL` in `src/agent.ts`
- Its own tools: `src/tools.ts`
- The routine: `morningHello` in `src/index.ts`. It is created disabled.
