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

## Change

- What it says: `prompts/instructions.md`
- The model: `model` in `src/index.ts`
