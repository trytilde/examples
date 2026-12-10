# Hello Claude Agent SDK

**Tilde cannot host this agent today.** See [Where it runs](#where-it-runs). The code shows the wiring: read it and copy the part you need.

A small agent built with the [Claude Agent SDK](https://docs.claude.com/en/api/agent-sdk/overview) and wired to Tilde. It says hello, rolls dice, searches the web and runs code in a sandbox. It shows each Tilde primitive once.

**Needs:** a Parallel Search connection, which needs no account. The Tilde sandbox is on the Starter plan and up.

## What it shows

| Primitive | Where |
| --- | --- |
| Bundled tool | `roll_dice` in `src/tools.ts` (line 9), passed to the adapter as `bundled` in `src/agent.ts` (line 35) |
| Tilde-hosted tool | `tools` in `src/index.ts` (line 49): every Parallel Search tool |
| Tilde prompts | `prompts/instructions.md` and `prompts/today.md`, rendered in `src/agent.ts` (line 26) |
| Local skill | `skills/greetings/SKILL.md`. The adapter adds the `list_skills` and `read_skill` tools |
| Tilde-hosted skill | No code. See [Add a Tilde-hosted skill](#add-a-tilde-hosted-skill) |
| Tilde inference | `MODEL` and `inference: "default"` in `src/agent.ts` (lines 11 and 34), `model` in `src/index.ts` (line 43) |
| Tilde sandbox | `workspace` in `src/index.ts` (line 18) |
| Scheduled routine | `morningHello` in `src/index.ts` (line 31) |
| OpenTelemetry | The `respond` span in `src/agent.ts` (line 17), the `roll_dice` span with `dice.total` in `src/tools.ts` (line 20) |

The Claude Agent SDK is Claude Code as a library. `tildeQuery` from `@trytilde/sdk-claude-agent-node` wraps its `query`: Claude Code's own tools (`Bash`, `Read`, `Write`, ...) stay off, and Tilde's tools reach Claude as `mcp__tilde__<name>` from an MCP server inside the agent's process. The SDK has no model client to build. The adapter sends Claude Code's model calls to the inference alias you name.

## Where it runs

The Claude Agent SDK starts the Claude Code binary as a subprocess. The binary is a platform package of about 400 MB. A deployment hosted by Tilde is one bundled module of at most 45 MiB without `node_modules`, so it cannot hold the binary, and a run there fails with "Native CLI binary ... not found". Until hosted deployments can carry it, run this agent where `node_modules` is installed: your own server or container.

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
tilde chat "Hello Claude Agent SDK"
```

Today the deploy succeeds and each run fails, because the hosted bundle has no Claude Code binary. See [Where it runs](#where-it-runs).

The routine is created disabled. Turn it on in Tilde, or add `enabled: true` to `morningHello` in `src/index.ts` and deploy again.

## Add a Tilde-hosted skill

A skill group assigned to the agent in Tilde reaches it on its next invocation. The code does not change.

```sh
tilde skills catalog                                   # ready-made groups
tilde skills enable-catalog <group> --team <team>
tilde skills assign hello-claude-agent-sdk <source-id>
```

## See its telemetry

Tilde exports the agent's logs and traces with no setup.

```sh
tilde traces search hello-claude-agent-sdk --since 1h
tilde logs search hello-claude-agent-sdk --since 1h
```

A trace holds the `respond` span, each model call, each Tilde or bundled tool call, and the `roll_dice` span with `dice.total`. Claude Code's own telemetry is not part of it.

## Change

- What it says: `prompts/instructions.md` and `prompts/today.md`
- How it greets: `skills/greetings/SKILL.md`
- The model: `MODEL` in `src/agent.ts`
- Its own tools: `src/tools.ts`
- The turn limit: `maxTurns` in `src/agent.ts`
