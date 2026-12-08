# Software engineer

Fixes the bugs Sentry reports. It opens a pull request and never merges.

When Sentry reports a new error, it will:

1. Read the error in Sentry.
2. Check that no open pull request already fixes it.
3. Clone your repository in a sandbox and reproduce the error with a failing test.
4. Fix the cause and run your tests.
5. Push a `sentry/*` branch, open a pull request and link it on the Sentry issue.

## Needs

| | |
|---|---|
| GitHub connection | named `github`, a GitHub App installed on your repository |
| Sentry connection | named `sentry`, made with an internal integration's token |
| Sandbox | Tilde Cloud's, which every team has |

`tilde deploy --dry-run` links to any connection you are missing.

## Set up

Do these once.

1. **Name your repository.** Set `repository` in `src/index.ts` to `owner/name`.
2. **Let the GitHub App push.** In GitHub, open the App's settings, set Repository permissions →
   Contents to **Read and write**, and accept the new permission on the installation.
3. **Send Sentry issues to Tilde.**
   1. In Tilde, open the Sentry connection and copy its webhook URL.
   2. In Sentry, create an Internal Integration with that webhook URL. Give it Issue & Event
      **Read & Write** and subscribe it to **issue** webhooks.
   3. Paste the integration's auth token and client secret into the Tilde connection.

   A connection made with "Sign in with Sentry" will not work: it sends no issues.
4. **Turn the routine on.** In Tilde, open the agent's Routines tab and switch on "Fix a Sentry
   issue".

## Run

After `pnpm install` at the repo root:

```sh
tilde deploy --dry-run   # show the plan
tilde deploy
```

Try it before turning the routine on. In the agent's chat:

> Fix Sentry issue API-123

## Change

- Which issues start it: the routine's `filters` in `src/index.ts`
- How to install and test your repository: `skills/fix-a-bug/SKILL.md`
- The pull request's title and body: `skills/open-the-pull-request/SKILL.md`
