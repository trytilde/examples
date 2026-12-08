---
name: references
description: What to attach to an issue during triage (code, the pull request that introduced a bug, related issues, wiki pages) and what to write to the wiki.
---

# References

Attach with `addReference` `{ key: "<issue id>", input }`. Attach what the Planner would
otherwise have to find again; four good references beat fifteen.

- **Code** (`kind: "code"`): where the behaviour lives or the failure is thrown. `target` the
  repository (`owner/name`), `title` the file's path, `line` the line, `url` a permalink to that
  line at a commit (`https://github.com/<owner>/<repo>/blob/<sha>/<path>#L<line>`), not a branch
  link that will drift. Find it with `github_search_code` and confirm with
  `github_get_file_content`.
- **Pull request** (`kind: "pull_request"`): `target` `owner/name#n`, `title` its title, `url`
  its page. `relation: "introduced"` only when you verified it: the bug's code was added or
  changed by it (compare the file's history) and the timing fits. Otherwise `related`.
- **Issue** (`kind: "issue"`): `target` the other issue's id or tracker key, `title` its title,
  `relation`: `duplicate` (settled by `submitTriage`, do not also attach), `blocks`, `related`.
- **Wiki** (`kind: "wiki"`): `target` the folder (the repository's name, or `shared`), `title`
  the page's path, `url` its link. Only pages that bear on the issue.

Incidents are not references: an incident is attached to its issue by its own triage
(`attachIncident`), and `getIssue` lists them under `incidents`.

## Writing to the wiki

Only with `wiki.write`, and only what stays true beyond this issue:

- how to recognise a recurring failure and what it turned out to be (`<repo>/failures/<name>`),
- which component owns a behaviour that was hard to find (`<repo>/map`),
- a tracker or monitoring convention you had to work out (`shared/conventions`).

Read the page first (`wiki.read`) and edit it rather than adding a second page on the same thing.
Keep it short, dated, with links to the issue and the code. Never write an issue's whole analysis
there; that belongs in your `summary`.
