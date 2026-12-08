// Who may do what, in Cedar.
//
// Principals are the token's subject and the actors acting for it; each must be allowed. Tilde
// Cloud mints them: `user:<id>` for a signed-in person of the organization (the spaces) and
// `agent:<id>` for a registry agent calling through its `tilde_ontology` tool source. The
// gateway admits only its own organization's tokens, so being one of these is membership; to
// narrow a permit to a group of people, add `&& principal in Group::"<team>/<name>"`.
//
// People and agents read everything. Agents run their stages (begin, report, submit, attach,
// record reviews) and file issues; people start and move issues, correct them and file issues;
// both attach references and change the settings (the factory, its repositories, start rules and
// tracker mappings): an agent only through the tools its configuration grants, which none of these
// agents is given. An agent never starts a stage a rule or a
// person did not ask for.
//
// Talking to Ash. A person Tilde knows (signed in, or writing from a Slack or Google Chat account
// they linked to their Tilde account) is the subject and Ash its actor: both must be permitted, so
// Ash reads and files issues for them only as far as these policies let that person (narrow a
// people's permit with a group to narrow it through Ash too). Anyone else talking to Ash, from an
// unlinked chat account or an embedding application, is Ash on its own: the subject is the agent,
// tagged with the conversation's `thread` and no `routine` (a stage's run always has one). For
// them Ash answers about progress (the board, issues, pull requests' state) but does not file
// issues, read conversations or incidents (production errors can carry customer data), or read
// diffs: the `unlinked-*` forbids below, and the progress reads themselves (reads.ts
// `unlinked`) leave out incidents and the conversation an issue was filed from. Ash tells such a
// person how to link their chat account to their Tilde account.
//
// Chatting with an agent from the board (the thread panels, `<AgentChat>`) is Cedar's
// `ChatWithAgent` on the agent, in the registry thread the panel shows: every person may, with
// any of the factory's agents. Tilde opens only threads a routine started (a stage's run) or
// the person is already in, so this permits no one into another person's own conversation.
import { type CedarText, cedar, chatWithAgent, lake, openSpace, policy, query, readField, space } from "@trytilde/ontology";
import { createIssue, FactoryView, settingsActions } from "./factory.ts";
import { incidentAgentActions, IncidentView, startIncidentTriage } from "./incident.ts";
import { IssueView, peopleActions, referenceActions, runActions } from "./issue.ts";
import { pullRequestFiles, PullRequestView, recordReview, resolveFinding } from "./pull-request.ts";
import { findIncidents, lakeReads, listThreads } from "./reads.ts";
import { liveViews } from "./realtime.ts";

const person = cedar`principal.type == "user"`;
const agent = cedar`principal.type == "agent"`;
const member = cedar`(${person} || ${agent})`;
/** An agent on its own in a conversation: someone Tilde cannot name a person for is talking to it. */
const unlinked = cedar`(${agent} && principal.hasTag("thread") && !principal.hasTag("routine"))`;
/** The spaces in ./spaces, by directory name. */
const spaces = ["board", "threads", "pulls", "settings"];
const list = (handlers: { name: string }[]): CedarText => ({ kind: "cedar", text: handlers.map((h) => `Action::"${h.name.charAt(0).toUpperCase()}${h.name.slice(1)}"`).join(", ") });

export const policies = [
  // ------------------------------------------------------------------ seeing the factory
  policy("members-read", cedar`permit(principal, action in [${list(lakeReads)}], resource == ${lake}) when { ${member} };`),
  policy("members-watch", cedar`permit(principal, action in [${list(liveViews)}], resource == ${lake}) when { ${member} };`),
  policy("members-query", cedar`permit(principal, action == ${query}, resource) when { ${member} };`),
  policy("members-read-fields", cedar`permit(principal, action == ${readField}, resource) when { ${member} };`),
  ...spaces.map((id) => policy(`people-open-${id}`, cedar`permit(principal, action == ${openSpace}, resource == ${space(id)}) when { ${person} };`)),
  policy("people-chat-with-agents", cedar`permit(principal, action == ${chatWithAgent}, resource) when { ${person} };`),
  policy("members-read-diffs", cedar`permit(principal, action == ${pullRequestFiles}, resource is ${PullRequestView}) when { ${member} };`),

  // ------------------------------------------------------------------ issues
  policy("agents-run-stages", cedar`permit(principal, action in [${list(runActions)}], resource is ${IssueView}) when { ${agent} };`),
  policy("people-steer-issues", cedar`permit(principal, action in [${list(peopleActions)}], resource is ${IssueView}) when { ${person} };`),
  policy("members-attach-references", cedar`permit(principal, action in [${list(referenceActions)}], resource is ${IssueView}) when { ${member} };`),
  policy("members-file-issues", cedar`permit(principal, action == ${createIssue}, resource is ${FactoryView}) when { ${member} };`),

  // ------------------------------------------------------------------ incidents
  policy("agents-triage-incidents", cedar`permit(principal, action in [${list(incidentAgentActions)}], resource is ${IncidentView}) when { ${agent} };`),
  policy("people-start-incident-triage", cedar`permit(principal, action == ${startIncidentTriage}, resource is ${IncidentView}) when { ${person} };`),

  // ------------------------------------------------------------------ settings
  policy("members-change-settings", cedar`permit(principal, action in [${list(settingsActions)}], resource is ${FactoryView}) when { ${member} };`),

  // ------------------------------------------------------------------ reviews
  policy("agents-review", cedar`permit(principal, action in [${recordReview}, ${resolveFinding}], resource is ${PullRequestView}) when { ${agent} };`),
  policy("people-resolve-findings", cedar`permit(principal, action == ${resolveFinding}, resource is ${PullRequestView}) when { ${person} };`),

  // ------------------------------------------------------------------ people Tilde cannot name
  policy("unlinked-no-filing", cedar`forbid(principal, action == ${createIssue}, resource) when { ${unlinked} };`),
  policy("unlinked-no-restricted-reads", cedar`forbid(principal, action in [${list([findIncidents, listThreads])}], resource == ${lake}) when { ${unlinked} };`),
  policy("unlinked-no-diffs", cedar`forbid(principal, action == ${pullRequestFiles}, resource) when { ${unlinked} };`),
];
