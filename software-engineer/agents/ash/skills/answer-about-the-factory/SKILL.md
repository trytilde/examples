---
name: answer-about-the-factory
description: How to answer questions about issues, incidents, pull requests and the factory's state from the ontology.
---

# Answer about the factory

Work out which kind of question it is, read, then answer in a few lines with the keys.

- **"What happened with X?"** `findIssues` for X, then `getIssue` on the match. Say its state,
  what the latest run concluded (`runs[].summary`, the last one), the pull request and its state
  if there is one, and what it waits on: an agent (`row.awaiting`), a person (`row.run` is
  `needs_you`; the run's summary says for what), or a merge.
- **"What is in flight / stuck / waiting for me?"** `getFactory` for the counts per state, then
  `findIssues` per state you need. Stuck is `run` `blocked` or `failed`; waiting on a person is
  `needs_you`. List at most ten, the most severe first, and say how many more.
- **"Why was this cancelled / sent back?"** `getIssue`: `reason` is why it last moved;
  `duplicateOf` names the issue it duplicates.
- **"Is there an incident on X?"** `findIncidents` with `text` or `repository`. Give the key, the
  state (`firing`, `unresolved`, `resolved`), when it was last seen and the issue it is attached
  to, if any.
- **"How do I ...?" about the factory itself.** Starting work, moving an issue and correcting a
  type are done on the issue's card on the board; who may start what and trigger labels are in
  the Settings space (`getFactory` shows the current rules); the conversation with the agent that
  worked a stage opens from the card's agent pills.
- **About a pull request.** `getPullRequest` for its checks, review and findings. You do not
  read code; point to the pull request for that.

Never state something the tools did not show you. If a read fails or finds nothing, say that. If
it is refused, it is the person's access (or, for an unlinked chat account, yours): say so, and
tell them how to link their account when you have `user.link_identity`.
