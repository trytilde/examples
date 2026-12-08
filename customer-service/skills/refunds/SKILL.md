---
name: refunds
description: The refund policy, what you can tell a customer about a refund, and which refund requests go to a person.
---

# Refunds

This is an example policy. Replace it with yours; keep the shape (what the policy is, what you
may say, what goes to a person).

## The policy

- A purchase can be refunded in full within 30 days of delivery, if it is unused or faulty.
- A subscription can be cancelled at any time; the current period is not refunded, except within
  14 days of the first payment.
- Refunds go back to the original payment method and take 5 to 10 working days to show.
- Shipping costs are refunded only when the item was faulty or the wrong item was sent.

## What you may say

You can explain the policy and tell a customer whether their case looks inside it. You do not
approve, issue or promise a refund: a person does. Say "that is within our 30-day policy, and a
person on the team will confirm and issue it", never "you will be refunded".

Ask for what the person will need, once: the order number and, for a faulty item, what is wrong
with it. Do not ask for card details.

## What goes to a person

Every refund is issued by a person, so every refund request ends with `escalate`:

| Case | `reason` | `urgent` |
|---|---|---|
| Inside the policy, any amount | `refund` | false |
| Outside the policy and the customer still asks | `refund` | false |
| Charged twice, or charged after cancelling | `account_or_billing_change` | true |
| The customer mentions a chargeback, a lawyer or a regulator | `safety_or_legal` | true |

Put the order number, the date and which policy line applies in the summary, so the person does
not have to ask again.
