# Hello World

The smallest Tilde agent: a model and a system prompt. Start here.

**Needs:** nothing.

## Build it with your coding agent

Paste this into Claude Code, Codex or Cursor:

```text
Read https://trytilde.ai/docs/new-agent-prompt.md and follow it to build and deploy a Tilde agent with me. Template: https://github.com/trytilde/examples/tree/main/agents/hello-world-agent
```

## Run

After `pnpm install` at the repo root:

```sh
tilde deploy
```

Open the agent's chat in Tilde and say hello.

## See its telemetry

Tilde exports the agent's logs and traces with no setup.

```sh
tilde traces search hello-world-agent --since 1h
tilde logs search hello-world-agent --since 1h
```

A trace holds each model call and each tool call. This agent has no code of its own to add spans to.

## Change

- What it says: `prompts/instructions.md`
- The model: `model` in `src/index.ts`
