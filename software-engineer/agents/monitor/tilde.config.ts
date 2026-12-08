/**
 * The Monitor in Tilde's registry. A stage request starts it when an issue's pull request has
 * merged: it records what to watch and until when. Its hourly sweep then settles every issue
 * whose window has passed: done, or back to the Engineer with the evidence of a regression.
 */
import { type AgentSpec, defineAgent } from "@trytilde/iac";
import { managedInference } from "../../connections.ts";
import { capabilities, gitReads, type Model, monitoringReads, ontology } from "../../lib/agent/config.ts";
import { routines } from "./routines.ts";

/** Its model (lib/agent/config.ts `Model`). */
export const model: Model = { id: "zai/glm-5.3", maxSteps: 60 };

export const agent: AgentSpec = defineAgent({
  key: "monitor",
  name: "Monitor",
  description: "Monitoring: watches a merged change for a regression before its issue is done.",
  capabilities,
  concurrency: "queue",
  inference: { default: managedInference },
  channels: [{ access: "private" }],
  tools: [ontology("beginStage", "reportProgress", "submitMonitoring", "watchUntil", "listMonitoring", "addReference"), gitReads, ...monitoringReads],
  routines,
  deploy: { target: "hosted" },
});
