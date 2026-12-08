# Software engineer

A software factory on Tilde: your issues and incidents on a board, worked by agents from report
to a reviewed pull request that a person merges and an agent then watches. The Engineer builds
each issue in a sandbox and opens the pull request; a Triager, a Planner, a Reviewer and a Monitor
do the stages around it, and Ash answers in chat.

Unlike the other examples this one is a whole Tilde project, not a single agent: six agents and
the **ontology** they share (the issues, pull requests and runs as data, the board that shows
them, and the rules that start each agent). One deploy from here creates all of it on Tilde
Cloud.

## What it needs

| | |
|---|---|
| Tilde Cloud | Ontologies run on Tilde Cloud only |
| GitHub connection | A GitHub App installation on the repositories it works on (`github/github`, type `github_app`). Required: it carries the code, the pull requests and GitHub Issues |
| Managed sandbox | `tilde_sandbox/sandbox`, which every team has: where the Planner, Engineer and Reviewer run code |
| Model | `zai/glm-5.3` on Tilde's managed inference (`tilde/inference`), set per agent in `agents/<key>/tilde.config.ts` |
| Optional | Linear (issues), Sentry and AWS CloudWatch (incidents), Slack or Google Chat (Ash). Left `null` in `connections.ts`, the project deploys without them |
| On your machine | Node 24, pnpm 10 and [Task](https://taskfile.dev) |

## Versions

This project is pinned to the `0.0.1` Tilde packages (`@trytilde/iac`, `@trytilde/sdk`,
`@trytilde/ontology`, `@trytilde/spaces`) and brings its own CLI (`@trytilde/cli` 0.0.1, run as
`pnpm exec tilde`). That is the release whose `defineProject` declares ontologies; the `0.0.5`
packages the other examples use do not declare them yet. Two things follow:

- Use `pnpm exec tilde` (or the `task` commands below) here, not a globally installed `tilde`.
- This CLI has no `tilde login`: it reads `TILDE_URL` (`https://api.trytilde.ai`) and
  `TILDE_API_KEY` (an API key made in Tilde) from the environment.

`@trytilde/ontology` and `@trytilde/spaces` are Tilde Cloud's packages under their own licence
(each package's `LICENSE`). The code in this folder is Apache-2.0 like the rest of this
repository.

## Make it your own

Change any part of it. What you tune while it runs (its repositories, how work starts, how its
trackers read, its name) is the factory's data, changed in the board's **Settings** space with no
deploy. Everything else is this project's code and configuration, each part beside what it
configures (below), deployed with `task deploy`.

To start smaller, keep the ontology and remove agents: delete an `agents/<key>/` folder and its
line in `tilde.config.ts`, and its key in the Taskfile's `AGENTS` and in `test/`, which expect
all six. A stage with no agent waits for a person, who moves the card on the board.

## How it works

An issue goes through **Intake → Triage → Planning → In progress → Review → Monitoring → Done**
(or **Cancelled**). Issues arrive from GitHub Issues and Linear, or are made in Tilde: on the
board ("+ Issue") or by Ash from a chat. Sentry issues and CloudWatch alarms arrive as
**incidents**: an incident is not work by itself; triage attaches it to the issue it belongs to
(filing one in GitHub Issues if there is none) or dismisses it.

| Agent | Stage | What it does | Ends its run with |
|---|---|---|---|
| **Ash** | (chat) | Files issues and answers questions about the factory, in Tilde chat and the team's Slack or Google Chat | `createIssue`, when asked |
| **Triager** | Triage | Classifies an issue, finds duplicates and references; gives an incident its issue | `submitTriage`; `attachIncident` / `dismissIncident` |
| **Planner** | Planning | Reads the code in a sandbox, writes the plan | `submitPlan` |
| **Engineer** | In progress | Builds the plan in a sandbox, pushes a `factory/*` branch, opens the pull request | `submitWork` |
| **Reviewer** | Review | Reviews the pull request from its own context, records findings | `recordReview`, `submitReview` |
| **Monitor** | Monitoring | Watches the merged change for a regression for a window | `watchUntil`, then `submitMonitoring` from its hourly sweep |

How an agent starts and ends:

1. A result names the stage the issue waits for next (a new issue waits for triage; a merged pull
   request makes an issue in Review wait for monitoring). A card moves when the next agent picks
   it up.
2. The ontology decides whether that stage's agent starts now, by the stage's **start rule**
   (the Settings space; defaults in `ontologies/factory/defaults.ts`): a person pressed Start, a trigger label
   was added by an allowed identity, or the stage starts by itself for an allowed reporter. If so
   a **stage request** exists (`StageRequest`), and its creation is the signal
   `tilde_ontology.stage_request.created` of the environment's own Tilde connection
   (`requests.ts` declares it: `signals: ["created"]`).
3. The agent's routine takes the requests of its stage. Each firing is a new Tilde thread: that
   thread is the run's own conversation, which the board opens as a chat.
4. The agent's code calls `beginStage` before any model call (a stale request ends the run
   there), the model works from the brief, and the run ends with the stage's submit action,
   which is the only way an agent moves an issue. Going back always carries a reason.

People merge pull requests. Agents never merge, never push a default branch and never change a
person's tracker issue beyond commenting.

## Layout

```
tilde.config.ts          the Tilde project: the agents, the ontology's environment and the connections it binds
connections.ts           the organization's Tilde connections used, as typed references (git required; Linear,
                         Sentry, AWS and the chat channel optional: null leaves one unbound)
ontologies/factory/      the ontology (its ontology.ts lists the files)
  lifecycle.ts           states, stages, results and the start rule: plain functions, no SDK
  defaults.ts            the settings a new factory starts with: start rules, tracker mappings
  factory.ts             the factory's settings as data (Factory, Repository, StageSettings, TrackerMapping)
                         and the actions that change them; the issues made in Tilde
  connections.ts         connections: github (required), linear, sentry, aws (optional)
  sources/               one module per provider and the shapes they answer in; monitoring.ts: where Sentry
                         and CloudWatch are polled; mappings.ts: how tracker labels read, from the settings
  issue.ts incident.ts pull-request.ts catalog.ts    the other objects, views and actions
  requests.ts            StageRequest: which stage's agent should start; its creation is the signal
  grids.ts reads.ts realtime.ts policies.ts
  spaces/                board, threads, pulls, settings (React over the ontology's handlers)
agents/<key>/            ash, triager, planner, engineer, reviewer, monitor; each:
  tilde.config.ts        what Tilde's registry holds for it (tools, sandbox, channels, deploy target) and its model
  routines.ts            what starts it
  prompts/*.md           its prompts: instructions, and what its runs open with (mustache, `{{variable}}`)
  skills/*/SKILL.md      its skills
  src/index.ts           its entry module (hosted by Tilde): declares the prompts and skills, runs the model
lib/agent/               what the agents share: the model loop, the stage run, tools and sandboxes
lib/prompts.ts           prompt text several agents share: partials (`{{> ontology}}`) and the stage runs' messages
test/                    unit tests: the lifecycle, the models' SQL on an in-process Postgres, the project's spec,
                         the agents' prompts and settings reads
```

## Making it your own

**Settings (data, no deploy).** The Settings space changes, through the ontology's actions:

| Section | Action | What it decides |
|---|---|---|
| How work starts | `saveSettings` | Per stage: whether its agent starts by itself, whose issues and labels may start it, its trigger labels |
| Repositories | `saveRepository`, `removeRepository` | Which repositories the factory works on, what each is, the commands agents install, test and lint it with, its dev server, and which Sentry projects and CloudWatch alarm prefixes are its |
| Trackers | `saveMappings` | Which labels mean each type and severity, per tracker; what Linear's priorities and workflow states mean |
| Factory | `saveFactory` | Its name, the prefix of issues made in Tilde (`FAC-12`), **from when work starts by itself**, the Monitor's window, the Linear teams it takes |

The agents read them from the ontology (`getFactory`) when a run starts.

**Configuration (code, `task deploy`).**

| What | Where |
|---|---|
| Which of the organization's connections are used | `connections.ts` (bound to the ontology in `tilde.config.ts`) |
| An agent's model and step limit | its `agents/<key>/tilde.config.ts` (`model`) |
| An agent's tools, sandbox, channels and routines | its `agents/<key>/tilde.config.ts`, `routines.ts` |
| The sandbox image, the agents' commit identity, which repositories and services sandboxes reach | `lib/agent/config.ts` (`serviceReads`) |
| What an agent is told | its `prompts/*.md`, `skills/`; shared text in `lib/prompts.ts` |
| Where Sentry and CloudWatch are polled | `ontologies/factory/sources/monitoring.ts` |
| Everything else (objects, pipelines, spaces, policies, a new provider) | the ontology, the agents' code |

Three things to know:

- **A new factory starts nothing by itself** (`autoStartFrom` is empty). Connecting a tracker
  brings its whole backlog onto the board; issues and incidents created before `autoStartFrom`
  never start an agent by themselves (a person can still press Start on any). Set it in the
  Settings space when the factory goes live.
- **Optional connections.** Git is required and carries GitHub Issues. Linear, Sentry and AWS are
  optional: with the connection null in `connections.ts` the environment deploys with it unbound,
  that provider's pipelines do not run and no agent gets its tools. To add one later: connect it
  in Tilde, name it in `connections.ts` (and set where it is polled in `sources/monitoring.ts`
  for Sentry or AWS), deploy.
- **Identities** in a start rule are tracker identities, lower case: a GitHub login, a Linear
  user's email. They decide whose issues start a stage by itself and whose trigger labels count.
  Who may press Start on the board, or change the settings, is the ontology's Cedar policy
  (`ontologies/factory/policies.ts`): by default every signed-in person.

## The wiki

Agents read the organization's wiki for context and write what they learn to it: a folder per
repository (`<repo>/architecture/…`, `<repo>/development`, `<repo>/conventions`,
`<repo>/failures/…`, `<repo>/map`) and `shared/…`. The wiki is not declared in this project: link
a read-write wiki to the agents in Tilde after the first deploy and they get its tools. Every
prompt works with no wiki, or an empty one.

## Deploying

With `TILDE_URL` and `TILDE_API_KEY` set for the two `deploy` commands:

```sh
task setup          # pnpm install
task check          # everything that needs no Tilde (below)
task build          # each agent's deployable artifacts, contacting no server
task deploy:plan    # what a deploy would do, and every missing connection with a link (TILDE_URL, TILDE_API_KEY)
task deploy         # deploy the ontology, then the agents
```

A first deploy, in order:

1. In Tilde, connect GitHub (a GitHub App installation on the organization's repositories) and
   whatever else `connections.ts` names. The team's managed sandbox and managed inference
   connections exist already.
2. Name the connections in `connections.ts`.
3. `task deploy`. One pass: it creates the ontology project `factory` and its `production`
   environment, builds the ontology and its spaces, binds the connections and rolls the version
   out, then applies the agents (their tools, sandboxes, routines and channels) and publishes
   their code to run hosted by Tilde. The agents use the environment's own connection,
   `tilde_ontology/factory-production`, for their ontology tools and for the signal that starts
   them: Tilde makes it with the environment, so nothing is set up by hand in between.
4. Turn registry events on for the environment (its settings in Tilde), so the board sees what
   each thread is doing and what it cost.
5. In the Settings space, add the repositories and check how the trackers read; set when work
   starts by itself when the factory should start working.
6. Link the wiki to the agents.

## Checks

`task check` needs no Tilde:

- type-checks `tilde.config.ts`, `connections.ts`, the ontology, the agents and the tests;
- evaluates the ontology with the installed `@trytilde/ontology` (`build/ontology.ir.json`);
- runs the unit tests (`test/`): the lifecycle's rules; the ontology's models **executed** on an
  in-process Postgres over provider-shaped deliveries, including the start rule against the same
  cases as its TypeScript form, and the settings' data changing how sources read; the project's
  spec as it is and fully tailored (`test/fixtures/tailored/`); that each agent is granted every
  tool its prompts and skills name and declares the prompts its code renders; and what a run
  reads of the settings.

`task build` writes each agent's deployable artifacts (its hosted bundle, declarations and spec)
to `build/agents/<key>/`, as a deploy would, contacting no server.

Ontologies run on Tilde Cloud only. `task ontology:check` (`tilde deploy --check`, with
`TILDE_URL` and `TILDE_API_KEY`) has Tilde compile the ontology (SQL, Cedar, pipelines, connections)
and builds the spaces against the contract it answers, deploying nothing. The spaces import that
contract, so they are type-checked there and not by `task check`.

## Adding a provider

Providers are modules, so adding one changes no model that reads them.

- **An issue tracker** (Jira, GitLab issues): add `ontologies/factory/sources/<provider>.ts` with
  its pipeline(s), an `issues` model in `trackerIssueColumns` and a `labelEvents` model in
  `labelEventColumns` (`sources/shapes.ts`); add its connection to `connections.ts`, its entry to `trackers`
  and its pipelines to `pipelines` in `sources/index.ts`; add the provider's key to the Issue
  object's `source` values and to the spaces' brands; give it tracker mappings (the `tracker` of
  `TrackerMapping`, defaults in `defaults.ts`, read with `sources/mappings.ts`); add its connection
  to `connections.ts`, bind it in `tilde.config.ts`, and give the Triager its tools.
- **Monitoring** (Datadog, PagerDuty): the same with an incidents model in `incidentColumns`,
  listed in `monitors`, its source value on the Incident object, where it is polled in
  `sources/monitoring.ts`, a Repository field saying which of its incidents are a repository's,
  and its read tools in `lib/agent/config.ts` (`monitoringReads`).
- **A git forge** (GitLab): its pull requests in `pull-request.ts`' shape, an egress grant for it
  in the sandbox blueprints (`lib/agent/config.ts`) and its tools for the agents.

`test/models.test.ts` shows how to prove a new provider's model on deliveries shaped like its own.
