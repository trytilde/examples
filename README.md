# Tilde Agent Examples

Production-oriented examples for building agents with Tilde.

Each top-level folder is an independent project with its own dependencies,
application code, Tilde state, setup guide, and deployment instructions.

| Example | What it demonstrates |
| --- | --- |
| [`sales`](./sales) | Starting agent. Qualifies an inbound lead: looks it up in HubSpot, researches the company, scores the fit in code, drafts the reply and logs it. A person sends. |
| [`customer-service`](./customer-service) | Starting agent. Answers support questions from skills and a Tilde wiki, and hands over to a person when it is not sure. |
| [`software-engineer`](./software-engineer) | Starting project. A software factory: an ontology, its board and six agents that take an issue from triage to a reviewed pull request. Tilde Cloud only. |
| [`hello-world-agent`](./hello-world-agent) | Minimal signed ChatKit agent with Next.js, the Vercel AI SDK, and a Vercel UI channel. |
| [`code-review-bot`](./code-review-bot) | GitHub-triggered pull request reviews with Vercel AI SDK, Tilde MCP, GitHub reverse proxying, and an ephemeral Modal sandbox. |
| [`sentry-remediation-bot`](./sentry-remediation-bot) | Sentry issue signals routed to one per-issue ChatKit session that fixes the repository in Modal, opens a GitHub PR, and links it back to Sentry. |

The examples intentionally keep application code separate. You can copy one
folder without adopting a monorepo or workspace layout.

## Starting agents

`sales`, `customer-service` and `software-engineer` are written with `defineAgent`
and deployed with the Tilde CLI. They use pnpm and commit their `pnpm-lock.yaml`.

| Example | Connections | Model |
| --- | --- | --- |
| `sales` | HubSpot, Tavily | `anthropic/claude-sonnet-5.5` on Tilde's managed inference |
| `customer-service` | None (optional: a Tilde wiki, a Slack or WhatsApp channel) | `anthropic/claude-sonnet-5.5` on Tilde's managed inference |
| `software-engineer` | GitHub (optional: Linear, Sentry, AWS, Slack) | `zai/glm-5.3` on Tilde's managed inference |

```sh
npm install -g @trytilde/cli      # the tilde command
tilde login                       # approve this machine in the browser

cp -r sales ../my-agent && cd ../my-agent     # or fork the repository and work in the folder
pnpm install

tilde deploy --dry-run            # the plan, and a link for every connection that is missing
tilde deploy                      # create the agent and run its code hosted by Tilde
tilde dev --url https://api.trytilde.ai --name "Sales"    # then run local code as that agent
```

`tilde dev` runs your local code as an agent that already exists, so deploy once
first. `tilde build` writes what a deploy would publish to `tilde-build/` without
contacting Tilde. `software-engineer` is a larger project with its own pinned CLI:
follow [its README](./software-engineer/README.md) instead.

These three folders are Apache-2.0 (each has its `LICENSE`), like the Tilde SDKs
they embed. The rest of the repository is under the root [LICENSE](./LICENSE).
