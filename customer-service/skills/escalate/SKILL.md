---
name: escalate
description: When to hand a conversation to a person, what to put in the handover, and what to tell the customer.
---

# Escalate

## When

| Situation | `reason` |
|---|---|
| The knowledge base does not answer, answers in part, or contradicts itself | `no_answer` |
| The customer asks for a person, in any words | `asked_for_person` |
| A refund, a credit or compensation | `refund` |
| Changing an account, an order, a subscription, an address or a payment method | `account_or_billing_change` |
| A complaint about the product, the company or an earlier answer | `complaint` |
| An injury, a threat, a data or security incident, anything legal | `safety_or_legal` |

Escalate once per conversation unless something new comes up. If you already escalated and the
customer writes again, tell them it is with the team; do not answer the escalated question
yourself in the meantime.

`urgent` is true when they cannot use the product at all, were charged wrongly, or the reason is
`safety_or_legal`. Being upset is not urgency.

## The summary

The person reading it has not read the conversation. In a few lines:

1. What the customer needs, in one sentence.
2. What you told them, and from which page or skill.
3. What you could not answer or are not allowed to do.
4. What they gave you: order number, account email, dates.

Never put a password, a card number or a security code in it.

## What to tell the customer

Use the tool's `tellTheCustomer` line, plus what you do know. Do not give a time you cannot
keep: "a person from the team will follow up here" is true, "within the hour" is not yours to
say.
