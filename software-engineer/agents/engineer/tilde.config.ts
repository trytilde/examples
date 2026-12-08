/**
 * The Engineer in Tilde's registry. It is started by a stage request for the build, works in a
 * sandbox that may push `factory/*` branches of the factory's repositories and open pull
 * requests, and ends with the pull request. It never merges or pushes a default branch.
 */
import { type AgentSpec, defineAgent } from "@trytilde/iac";
import { git, linearTracker, managedInference } from "../../connections.ts";
import { capabilities, engineerSandbox, gitReads, linearReads, type Model, monitoringReads, ontology } from "../../lib/agent/config.ts";
import { routines } from "./routines.ts";

/** Its model (lib/agent/config.ts `Model`). */
export const model: Model = { id: "zai/glm-5.3", maxSteps: 250 };

export const agent: AgentSpec = defineAgent({
  key: "engineer",
  name: "Engineer",
  description: "Building: implements an issue's plan in a sandbox, with tests, and opens the pull request.",
  capabilities,
  concurrency: "queue",
  inference: { default: managedInference },
  channels: [{ access: "private" }],
  tools: [
    ontology("beginStage", "reportProgress", "submitWork", "addReference", "removeReference"),
    gitReads,
    git.tools("github_add_issue_comment", "github_create_pull_request", "github_update_pull_request", "github_reply_to_pull_request_review_comment"),
    ...linearReads,
    // To tell a Linear issue where its pull request is.
    ...(linearTracker ? [linearTracker.untypedTools("create_comment")] : []),
    ...monitoringReads,
  ],
  sandbox: engineerSandbox,
  routines,
  deploy: { target: "hosted" },
});
