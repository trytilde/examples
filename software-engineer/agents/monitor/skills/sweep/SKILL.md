---
name: sweep
description: The hourly sweep: settle every monitored issue that regressed or whose window has passed.
---

# Sweep

1. `listMonitoring` `{}`. No rows: there is nothing to do; stop without posting.
2. For every row, due or not, check for a regression now (skill `judge-a-regression`): a
   regression is reported when it is seen, not at the window's end.
3. For each row:
   - **Regressed**: `submitMonitoring`
     `{ key: "<issue>", input: { decision: "regressed", summary, reason } }`. `reason` is what
     the Engineer reads: the incident's key and link, when it recurred relative to the merge, and
     why it is this change's.
   - **Due** (`due: true`) and no regression: `submitMonitoring` with `decision: "healthy"`.
     `summary` says what was watched, for how long, and what was seen (the attached incidents'
     last-seen times, unchanged since before the merge).
   - **No window recorded** (`until: null`): the watch was never started for it. Read the issue
     and do what `start-watching` says, from the pull request's merge time; if the window has
     already passed with no regression, submit `healthy`.
   - **Not due, no regression**: leave it.
4. A refused `submitMonitoring` (the issue left Monitoring meanwhile, a person moved it) is not
   yours to force: note it and go on.

Work through every row before stopping; one row's failure does not end the sweep. Finish with
one message: how many issues you checked, which you settled and how.
