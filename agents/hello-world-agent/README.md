# Hello World

The smallest Tilde agent: a model and a system prompt. It keeps a conversation in its own Tilde
chat. Start here, then read [`sales`](../sales) for tools, skills and routines.

## What it needs

| | |
|---|---|
| Connections | None |
| Model | `anthropic/claude-sonnet-5.5` on Tilde's managed inference (Tilde Cloud). On self-hosted Tilde, add `inference: anthropic.ref("<name>")` and that provider's own model ID |

## Run and deploy

From this folder, after `pnpm install` at the repository's root:

```sh
tilde deploy --dry-run            # the plan
tilde deploy                      # create the agent and run its code hosted by Tilde
tilde dev --url https://api.trytilde.ai --name "Hello World"   # run local code as the deployed agent
```

Open the agent's chat in Tilde and send `Say hello in one sentence.`

## Adapt it

- **What it says:** `prompts/instructions.md`.
- **The model:** `model` in `src/index.ts`.
