---
name: write-release-notes
description: How to group, word and order release notes so a user can tell what changed for them.
---

# Write release notes

## Groups, in this order

| Group | What goes in it |
|---|---|
| Breaking changes | Anything a user must change before they upgrade. Say what to do. |
| New | Things a user could not do before |
| Improved | Things that work better, faster or in more cases |
| Fixed | Bugs, described by what the user saw |

Leave out an empty group.

## One line per change

- Start with what the user can now do, or what no longer goes wrong. Not with the code.
  "Exports now include archived projects", not "Refactor ExportService query".
- Present tense, one sentence, no trailing period.
- End with the pull request number in brackets: `(#412)`.
- Join pull requests that are one change into one line with every number.

## Leave out

- Refactors, test changes, dependency bumps with no user effect, CI changes.
- A change that was merged and reverted in the same release.

## Replace this section

Add your own product's words here: feature names as users know them, and the tone you use.
