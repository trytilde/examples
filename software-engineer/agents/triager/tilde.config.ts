/**
 * The Triager in Tilde's registry. It is started by a stage request for triage: a new issue, or
 * an incident monitoring reported. It reads (the forge, the trackers, monitoring), files or
 * comments on tracker issues, and writes its result to the ontology; it changes no code.
 */
import { type AgentSpec, defineAgent } from "@trytilde/iac";
import { git, linearTracker, managedInference } from "../../connections.ts";
import { capabilities, gitReads, type Model, monitoringReads, ontology } from "../../lib/agent/config.ts";
import { routines } from "./routines.ts";

/** Its model (lib/agent/config.ts `Model`). */
export const model: Model = { id: "zai/glm-5.3", maxSteps: 80 };

export const agent: AgentSpec = defineAgent({
  key: "triager",
  name: "Triager",
  description: "Triage: classifies new issues, finds duplicates and references, and gives every incident an issue.",
  capabilities,
  concurrency: "queue",
  inference: { default: managedInference },
  // Its own Tilde chat: the people the ontology admits to its threads.
  channels: [{ access: "private" }],
  tools: [
    ontology("beginStage", "reportProgress", "submitTriage", "addReference", "removeReference", "beginIncidentTriage", "reportIncidentProgress", "attachIncident", "dismissIncident"),
    gitReads,
    git.tools("github_add_issue_comment", "github_add_labels_to_issue", "github_create_issue", "github_list_labels"),
    ...(linearTracker ? [linearTracker.untypedTools("get_issue", "search_issues", "create_comment")] : []),
    ...monitoringReads,
  ],
  routines,
  deploy: { target: "hosted" },
});
