# Software engineer

Fixes the bugs Sentry reports. A new Sentry issue starts it, and it:

1. reads the error in Sentry: the stack trace, the breadcrumbs, how often and since which release;
2. checks that no open pull request already fixes it;
3. clones the repository in a sandbox and reproduces the error with a failing test;
4. fixes the cause and runs the repository's tests, linter and type-checker;
5. pushes a `sentry/*` branch and opens a pull request that describes the bug, the cause and the
   fix, then links it in a note on the Sentry issue.

It opens pull requests and never merges: it has no tool that merges, and its sandbox cannot push
the default branch. A person reviews the pull request.

## What it needs

| | |
|---|---|
| GitHub connection | `github/github`, a GitHub App (type `github_app`) installed on the repository, with **Contents: Read and write** (see setup). Uses `github_get_repo`, `github_list_pull_requests`, `github_create_pull_request`, and carries the sandbox's `git clone` and `git push` |
| Sentry connection | `sentry/sentry`, type `token`: the auth token and client secret of a Sentry internal integration (see setup). Uses `sentry_get_issue_details`, `sentry_get_event_stacktrace`, `sentry_get_issue_breadcrumbs`, `sentry_search_issue_events`, `sentry_add_issue_note`, and sends the `sentry.issue.created` signal |
| Sandbox | `tilde_sandbox/sandbox`, Tilde Cloud's managed sandbox, which every team has. On self-hosted Tilde, an E2B or Modal connection: change `connection` and `template` of the blueprint in `src/index.ts` |
| Model | `anthropic/claude-sonnet-5.5` on Tilde's managed inference (Tilde Cloud). On self-hosted Tilde, add `inference: anthropic.ref("<name>")` and that provider's own model ID |

`tilde deploy --dry-run` lists whichever connection is missing, with a link that creates it. If
yours have other names, change `github.ref("github")` and `sentry.ref("sentry")` in
`src/index.ts`.

## Set it up

The deploy creates the agent, its sandbox blueprint (the image, the commit identity and the
GitHub grant) and its routine. Three things are yours to do, once:

1. **Name your repository.** Set `repository` in `src/index.ts` to `owner/name`. The sandbox may
   clone and push that repository only.
2. **Let the GitHub App push.** The GitHub App that Tilde creates can read code and write pull
   requests, but not push. In GitHub, open the App's settings (Settings → Developer settings →
   GitHub Apps → your app → Permissions & events), set Repository permissions → **Contents** to
   **Read and write**, save, then accept the new permission on the installation (GitHub asks the
   account's owner to review it). Without it the push is
   refused and the agent stops and says so.
3. **Send Sentry's issues to Tilde.** In Tilde, open the Sentry connection (Connections) and copy
   its webhook URL. In Sentry, Settings → Developer Settings → Custom Integrations → Create New
   Integration → Internal Integration: paste the webhook URL, give it Issue & Event **Read & Write** (it adds
   a note to the issue), subscribe it to **issue** webhooks, and save. Create an auth token on
   the integration and paste it and the integration's **client secret** into the Tilde
   connection (fields "Auth token" and "Integration client secret"). A Sentry connection made
   with "Sign in with Sentry" or an OAuth app has the tools but sends no signals: the routine
   needs the `token` type.

Then turn the routine on: it is created disabled. In Tilde, the agent's Routines tab, switch on
"Fix a Sentry issue"; or add `enabled: true` to it in `src/index.ts` and deploy.

## Run and deploy

From this folder, after `pnpm install` at the repository's root:

```sh
tilde build                       # what a deploy would publish, into tilde-build/
tilde deploy --dry-run            # the plan and anything missing
tilde deploy                      # this agent only
tilde dev --url https://api.trytilde.ai --name "Software Engineer"   # run local code as the deployed agent
```

Try it before turning the routine on: in the agent's chat in Tilde, write `Fix Sentry issue
API-123` with one of your own issues' short IDs. It works the same way from a message as from
the routine.

## Adapt it

- **Which issues start it:** the routine's `filters` in `src/index.ts`. Add
  `"data.issue.project.slug": ["api"]` to take one Sentry project only. To choose in Sentry
  instead, change `type` to `sentry.alert.triggered`, turn on Alert Rule Action on the
  integration and add it as an action of an alert rule (the issue is then `data.event.issue_id`
  in the prompt). `sentry.issue.regressed` starts it for a resolved issue that came back.
- **How it works in your repository:** `skills/fix-a-bug/SKILL.md` (how to install and test,
  what a fix must prove) and `skills/open-the-pull-request/SKILL.md` (the pull request's title
  and body).
- **The machine:** the blueprint in `src/index.ts`. `debian-node` or `debian-python` in place
  of `debian-full` if your tests need no Docker; `env` for variables the tests need
  (`secret.ref("NAME")` for a secret set in Tilde, never a literal).
- **The branch prefix:** `sentry/*` in the blueprint's grant, and the same prefix in the two
  skills and `prompts/instructions.md`.
- **More repositories:** add them to the grant's `repositories` and say in the routine's prompt
  which Sentry project is which repository.
- **Watching CI:** add `github_list_check_runs_for_ref` and `github_get_workflow_run_logs` to
  the GitHub tools and a step to `skills/open-the-pull-request/SKILL.md` that waits for the
  checks and fixes what fails.

## Licence

Apache-2.0: see [LICENSE](./LICENSE).
