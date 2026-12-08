# Tilde examples

Example agents for [Tilde](https://trytilde.ai), as one Tilde project: every folder in `agents/`
is an agent written with `defineAgent`, and `tilde deploy` from the root deploys them all.

| Agent | What it does | What it needs |
| --- | --- | --- |
| [`hello-world-agent`](./agents/hello-world-agent) | The smallest agent: a model and a system prompt, in its own Tilde chat. | Nothing |
| [`sales`](./agents/sales) | Qualifies an inbound lead: looks it up in HubSpot, researches the company, scores the fit in code, drafts the reply and logs it. A person sends. | HubSpot and Tavily connections |
| [`customer-service`](./agents/customer-service) | Answers support questions from skills and a Tilde wiki, and hands over to a person when it is not sure. | Nothing (optional: a Tilde wiki, a Slack or WhatsApp channel) |
| [`software-engineer`](./agents/software-engineer) | Fixes the bugs Sentry reports: reproduces and fixes the fault in a sandbox and opens a pull request. A person merges. | GitHub (a GitHub App that may push) and Sentry (an internal integration's token) connections, a sandbox |
| [`code-review-bot`](./agents/code-review-bot) | Reviews pull requests when they open or when a comment mentions it: inline P0-P2 findings and a summary. It never approves or merges. | A GitHub connection (a GitHub App), a sandbox |

All of them run `anthropic/claude-sonnet-5.5` on Tilde's managed inference (Tilde Cloud), and the
sandbox is Tilde Cloud's own. Each agent's README says what to change on self-hosted Tilde and
lists the setup steps the code cannot do for you.

## Layout

```
tilde.config.ts        the project: names the team its agents belong to (optional)
package.json           the workspace's tools: the Tilde CLI and TypeScript
pnpm-workspace.yaml    one workspace and one lockfile; every agents/* folder is a package
agents/<key>/          one agent
  src/index.ts         the agent: its model, tools, sandbox, routines and channels
  prompts/             instructions.md is its system prompt
  skills/              its skills
  package.json         its dependencies; depending on @trytilde/agent makes the folder an agent
```

## Use it

You need Node.js 22 or newer and pnpm 10.

```sh
npm install -g @trytilde/cli      # the tilde command
tilde login                       # approve this machine in the browser

git clone https://github.com/trytilde/examples.git && cd examples
pnpm install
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
exist first. Delete the folders of the agents you do not want.

Run one locally, as an agent that already exists (so deploy it once first):

```sh
cd agents/sales
tilde dev --url https://api.trytilde.ai --name "Sales"
```

Check your changes without contacting Tilde:

```sh
pnpm -r exec tsc --noEmit                 # type-check every agent
tilde build --agent sales                 # what a deploy would publish, into tilde-build/
```

## Add an agent

Copy `agents/hello-world-agent` to `agents/<key>`, then set `name` in its `package.json` and
`key` and `name` in its `src/index.ts`. Run `pnpm install`.

## Licence

`sales`, `customer-service` and `software-engineer` are Apache-2.0 (each has its `LICENSE`), like
the Tilde SDKs they embed. The rest of the repository is MIT: see [LICENSE](./LICENSE).
