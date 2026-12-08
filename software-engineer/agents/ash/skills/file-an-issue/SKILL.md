---
name: file-an-issue
description: How to turn what a person said in chat into one well-formed issue with createIssue.
---

# File an issue

1. Search first: `findIssues` with two or three distinctive words of the report, without a state
   filter. An open issue about the same thing: reply with its key and state instead of filing.
   A done or cancelled one about the same thing: file a new issue and say in its description
   that it follows `<key>`.
2. Decide whether you have enough. Enough is: what happened or what is wanted, and where. If the
   where is missing and `getFactory` lists more than one repository, ask which product or area;
   never ask for a repository name. If a bug report has no expected-versus-actual, ask what they
   expected. Two questions at most, in one message; if the person does not answer, file what you
   have and say what is missing in the description.
3. Call `createIssue` with `{ key: "factory", input }`:
   - `title`: what is wrong or wanted, in the reporter's terms, under 80 characters, no prefix
     like "Bug:". "Excel export does nothing on the markdowns page", not "Export issue".
   - `description`: Markdown. What the person saw, what they expected, where, since when, and
     any steps, error text or link they gave, quoted exactly. End with what is unknown.
   - `reporterName`: the person's name as the channel shows it.
   - `channel`: `slack` in Slack, else `app` (Google Chat too, with the space as `place`). `place`: the Slack channel (`#store-ops`) or the
     space the chat was opened from, if you know it.
   - `conversation`: the messages that led to the issue, in order, each
     `{ speaker: "person" | "ash", name, text, at }`. Only those; leave out small talk.
   - `attachments`: the links the person shared.
   - `type` and `severity`: only when the person stated them ("this is urgent, nobody can check
     out" is not a severity; "P1" is). `repository` (`owner/name`): only when the person named it
     or the factory has exactly one.
4. Post the result: the issue's key and a sentence saying it is in Intake. Nothing about who will
   work it or when.

If `createIssue` is refused, tell the person the issue was not filed and quote the reason. Do not
retry with invented values. A person writing from a chat account not linked to their Tilde account
cannot file through you: when you have `user.link_identity`, tell them how to link the account
(a code from their Tilde Connections page, sent to you in a direct message) before collecting the details, and
file once it is linked.
