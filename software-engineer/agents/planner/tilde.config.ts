/**
 * The Planner in Tilde's registry. It is started by a stage request for planning, reads the
 * issue's repository in a sandbox that cannot push, and writes the plan to the ontology.
 */
import { type AgentSpec, defineAgent } from "@trytilde/iac";
import { git, managedInference } from "../../connections.ts";
import { capabilities, gitReads, linearReads, type Model, monitoringReads, ontology, readerSandbox } from "../../lib/agent/config.ts";
import { routines } from "./routines.ts";

/** Its model (lib/agent/config.ts `Model`). */
export const model: Model = { id: "zai/glm-5.3", maxSteps: 80 };

export const agent: AgentSpec = defineAgent({
  key: "planner",
  name: "Planner",
  description: "Planning: reads the code an issue touches and writes the plan an engineer can build from.",
  capabilities,
  concurrency: "queue",
  inference: { default: managedInference },
  channels: [{ access: "private" }],
  tools: [ontology("beginStage", "reportProgress", "submitPlan", "addReference", "removeReference"), gitReads, git.tools("github_add_issue_comment"), ...linearReads, ...monitoringReads],
  sandbox: readerSandbox,
  routines,
  deploy: { target: "hosted" },
});
