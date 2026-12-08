/**
 * Prompt text several agents share. An agent's own prompts are Markdown in agents/<key>/prompts/
 * (mustache: `{{variable}}`, filled in by its code at run time); the text here is in code
 * because a hosted agent's bundle carries only its own folder's files.
 *
 * - `partials`: included in an agent's prompt as `{{> name}}` (lib/agent/model.ts `agentPrompts`),
 *   and registered with each prompt version that includes them.
 * - `stageRun`: the messages every stage agent's runs open with (lib/agent/stage.ts).
 */

export const partials: Record<string, string> = {
  factory: "The factory takes an organization's issues from report to merged, monitored change",
  recorded:
    "The run is already recorded: the board shows this thread as yours on that card, and a person can open it and write to you here. They read only what you post with the channel's message tool; your own text is private.",
  ontology: "The ontology is the factory's record. Its tools are named after its handlers, under the ontology's source.",
  secrets: "Never put secrets, tokens or customer data in anything you write: comments, issues, plans, references or the wiki.",
};

export const stageRun = {
  /** A run a stage request started: what it is for, the brief `beginStage` answered, and the repository's settings. */
  brief: `You work in {{factory}}'s software factory. Thread id: {{thread}}.

You were started for the {{subject}} \`{{key}}\` ({{stage}}, attempt {{attempt}}; reason \`{{reason}}\`: \`auto\` is the stage's start rule, \`label\` a trigger label, \`person\` a person's Start). The run is recorded and the {{subject}} is yours until you submit.

\`\`\`json
{{brief}}
\`\`\`

Its repository, as the factory's settings describe it (\`null\` when the brief names none yet; the factory's repositories are {{repositories}}):

\`\`\`json
{{repository}}
\`\`\`

End the run by calling {{submit}} with { key: "{{key}}", input: { ... } }.`,

  /** A person wrote in a stage run's thread. */
  reply: `You work in {{factory}}'s software factory. Thread id: {{thread}}.

A person wrote in this thread. What it works on (\`null\`: it has no run of yours on an issue; otherwise read the issue with getIssue before you answer):

\`\`\`json
{{work}}
\`\`\`

{{message}}`,

  /** The model ended its turn without the run's result. */
  unsubmitted: "You have not submitted a result, so `{{key}}` is stuck with you. Call {{submit}} now with what you have; if you could not finish, say so in it.",
};
