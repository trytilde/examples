# Starting agents: sales, customer service and a software engineer

PR: Pending

## Intent of the change

Tilde Cloud's console links to "starting agents" people copy. This adds the three it
links to, as top-level folders on `main`: `sales`, `customer-service` and
`software-engineer`. The first two are single agents written with `defineAgent`
(`@trytilde/agent` 0.0.5). `software-engineer` is the software factory project that
lived in Tilde Cloud's repository as `factory/template` (an ontology, its board and
six agents), which is being removed there and needs a home.

## Architecture changes

ADR review: no new decision. The folders follow the repository's existing rule that
each example is an independent project with its own dependencies and guide. The
existing examples and their runtime are unchanged.

```mermaid
flowchart LR
  Console["Tilde Cloud console: starting agents"] --> Repo["trytilde/examples (main)"]
  Repo --> Sales["sales/"]
  Repo --> Support["customer-service/"]
  Repo --> Factory["software-engineer/"]
  Sales --> CLI["tilde deploy (CLI 0.0.5)"]
  Support --> CLI
  Factory --> Pinned["pnpm exec tilde deploy (CLI 0.0.1)"]
```

## Summarized changes

- `sales/`: one `defineAgent` agent. Registry tools from a HubSpot and a Tavily
  connection, a `scoreLead` tool in code, two skills and a follow-up routine that is
  created disabled.
- `customer-service/`: one `defineAgent` agent. Answers from its skills and, when one
  is linked in Tilde, a wiki; an `escalate` tool in code records a blocked task for a
  person. No connection required.
- `software-engineer/`: Tilde Cloud's `factory/template` without its Storybook and
  without the task that needed Tilde's private `tilde-ontology` binary. Comments that
  named the Factory Manager, which is not part of this project, were reworded; no
  code changed. It stays on the `0.0.1` packages, the release whose `defineProject`
  declares ontologies.
- Each new folder carries an Apache-2.0 `LICENSE`, as the SDKs it embeds do. The
  root licence is unchanged.
- `README.md`: the three rows and a "Starting agents" section.
- Validation run from a clean clone with Node 24 and pnpm 10.33:
  - `sales`, `customer-service`: `pnpm install --frozen-lockfile`,
    `pnpm exec tsc --noEmit` and `pnpm exec tilde build` (CLI 0.0.5) all exit 0.
  - `software-engineer`: `pnpm install --frozen-lockfile`; `task check` (type-checks
    the configuration, ontology, tests and six agents, evaluates the ontology,
    20 of 20 unit tests pass); `task build` (`tilde build`, CLI 0.0.1, for each of
    the six agents) exits 0.
- Not verified: nothing was deployed. No `tilde deploy`, `tilde deploy --dry-run` or
  `tilde dev` ran against Tilde, so connection preflight, the HubSpot tool names
  (taken from Tilde's MCP catalog), the ontology's server-side compile and its spaces'
  type-check are unproven here.
- Outstanding: no CI workflow or Dependabot entry covers the new folders. Whether
  the older examples stay, and whether the root licence changes, is undecided.

## Critical to apply

no

Nothing deployed changes. The console's links resolve once these folders are on
`main`.
