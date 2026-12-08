import type { AgentContext } from "@trytilde/sdk";

/**
 * The agent's own calls into the ontology, made by its code around the model's run. They go
 * through the same tools the model gets: the `tilde_ontology` tool source of its configuration,
 * one tool per compiled handler, called by Tilde as this invocation's identity. The agent holds
 * no ontology credential.
 */

/** The ontology connection's tools by handler name: Tilde names a source's tools `<source>.<tool>`. */
function ontologyTools(ctx: Pick<AgentContext, "tools" | "toolSource">) {
  const marker = Object.keys(ctx.tools).find((name) => name.endsWith(".getIssue"));
  return marker ? ctx.toolSource(marker.slice(0, -".getIssue".length)) : {};
}

export class OntologyUnavailable extends Error {}

/** Call a view-less read (`input`) or, with `key`, a handler of a view instance. */
export async function callOntology<T>(ctx: Pick<AgentContext, "tools" | "toolSource">, handler: string, input: Record<string, unknown>, key?: string): Promise<T> {
  const tool = ontologyTools(ctx)[handler];
  if (!tool) throw new OntologyUnavailable(`this agent has no ontology tool ${handler}`);
  return (await tool.execute(key === undefined ? input : { key, input }, { toolCallId: `factory-${handler}` })) as T;
}

/** Whether a step of a model run called an ontology handler, by any of its tool names. */
export const called = (steps: { toolCalls: { toolName: string }[] }[], handlers: readonly string[]) =>
  steps.some((s) => s.toolCalls.some((c) => handlers.some((h) => c.toolName === h || c.toolName.endsWith(`.${h}`))));

/** A repository the factory works on, as `getFactory` answers it (the ontology's `Repository`). */
export type RepositorySettings = { fullName: string; defaultBranch: string; [field: string]: unknown };

/**
 * What the agents' code reads of the factory's settings at the start of a run: its name and
 * repositories, which the Settings space changes with no deploy. An
 * ontology that cannot answer leaves the run to go on with the defaults: the model has
 * `getFactory` too.
 */
export async function factorySettings(ctx: Pick<AgentContext, "tools" | "toolSource">): Promise<{ name: string; repositories: RepositorySettings[] }> {
  try {
    const { name, repositories } = await callOntology<{ name: string; repositories: RepositorySettings[] }>(ctx, "getFactory", {});
    return { name, repositories };
  } catch {
    return { name: "Factory", repositories: [] };
  }
}
