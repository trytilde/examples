---
name: findings
description: How to write review findings: what is blocking and what is a suggestion, and the form of each.
---

# Findings

A finding is `{ severity, path, line, text }`. `line` is the line in the branch's version of the
file; 0 for a finding about the file as a whole or something missing.

## Blocking

Would cause wrong results, lost or corrupted data, a crash, a security hole, a broken build or
deploy, or leaves the issue's ask unmet or unproven. Examples:

- a path that throws or returns the wrong value for an input that occurs,
- a query, command, path or HTML built from unchecked input,
- a migration that drops data, or cannot run on a table of production size,
- the bug's test passes without the fix, or the new behaviour has no test,
- a check weakened to pass, a secret committed,
- a caller of a changed function left on the old contract.

## Suggestion

Would make the change better and is the author's call: a clearer name, a simpler structure, an
extra test for an unlikely case, a comment where the reason is not obvious. Three good
suggestions at most; a review buried in nits hides what matters.

Not findings: preferences the repository's formatter and linter do not enforce, praise,
questions you can answer by reading the code (read it).

## The text

Say what goes wrong, when, and what would fix it, so the Engineer can act without asking:

> `cancelOrder` reads `order.warehouse.id` before the null check added on line 41, so a cancelled
> order with no warehouse still throws (the new test only covers `status: "open"`). Move the
> guard above line 38 and add the cancelled case to the test.

Not: "Possible null pointer here." Not: "Consider handling errors."

One finding per problem. The same mistake in five places is one finding that lists the places.
