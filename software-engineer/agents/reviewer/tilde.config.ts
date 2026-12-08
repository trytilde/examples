/**
 * The Reviewer in Tilde's registry. It is started by a stage request for review, from a context
 * of its own (it never sees the Engineer's thread), checks the pull request out in a sandbox that
 * cannot push, and records its review and verdict in the ontology. People merge.
 */
import { type AgentSpec, defineAgent } from "@trytilde/iac";
import { git, managedInference } from "../../connections.ts";
import { capabilities, gitReads, linearReads, type Model, ontology, readerSandbox } from "../../lib/agent/config.ts";
import { routines } from "./routines.ts";

/** Its model (lib/agent/config.ts `Model`). */
export const model: Model = { id: "zai/glm-5.3", maxSteps: 100 };

export const agent: AgentSpec = defineAgent({
  key: "reviewer",
  name: "Reviewer",
  description: "Review: reviews an issue's pull request against the issue and its plan, and says whether it is ready to merge.",
  capabilities,
  concurrency: "queue",
  inference: { default: managedInference },
  channels: [{ access: "private" }],
  tools: [
    ontology("beginStage", "reportProgress", "submitReview", "recordReview", "resolveFinding", "pullRequestFiles", "addReference"),
    gitReads,
    git.tools("github_add_issue_comment", "github_create_pull_request_review_comment"),
    ...linearReads,
  ],
  sandbox: readerSandbox,
  routines,
  deploy: { target: "hosted" },
});
