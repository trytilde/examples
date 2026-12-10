---
name: metrics
description: How this company defines each metric, and which metrics the weekly digest covers. Read it before you compute any metric.
---

# Metrics

Replace this file with your own definitions. A metric that is not here has no agreed definition:
say so and ask.

| Metric | Definition | Table |
|---|---|---|
| New signups | Rows created in the week | `users.created_at` |
| Active users | Distinct users with at least one event in the week | `events.user_id`, `events.created_at` |
| Paid conversions | Users whose first paid invoice is in the week | `invoices.user_id`, `invoices.paid_at` |
| Revenue | Sum of paid invoice amounts in the week, in the invoice currency | `invoices.amount`, `invoices.paid_at` |

## Weeks

A week is Monday 00:00 to Sunday 23:59, UTC.

## The weekly digest

One line per metric: this week, last week, the change in percent. Then two lines on what moved
most and one query a person could run to look closer.
