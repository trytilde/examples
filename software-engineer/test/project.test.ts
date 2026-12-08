// What `tilde deploy` would apply: the project's spec evaluated as the CLI evaluates it, as the
// template has it (nothing optional connected) and tailored (./fixtures/tailored). And that the
// agents can do what their prompts and skills tell them to: every tool they name is granted,
// every ontology handler granted is one the ontology compiles, and every prompt their code
// renders is declared with the variables the code fills in.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { before, test } from "node:test";
import { parseTrigger, stageRequested, stages } from "../ontologies/factory/lifecycle.ts";
import { defaultIR, tailored as tailoredFiles, tailoredProject } from "./lake.ts";

type Source = { connection: { slug: string; type?: string }; tools: string[] };
type Routine = { name: string; prompt: string; trigger: { cron?: { schedule: string }; signal?: { connection: { slug: string }; signalType: string; filters: { key: string; values: string[] }[] } } };
type Agent = {
  key: string;
  inference: { alias: string; connection: { slug: string } }[];
  tools: Source[];
  routines: Routine[];
  channels: { connection?: { slug: string }; access: string }[];
  sandbox?: { name: string; connection: { slug: string }; template: string; egress: { slug: string; connection: { slug: string }; configJson: string }[] };
  deployment: { target: string };
};
type Project = { agents: { key: string; json: Agent }[]; ontologies: Record<string, { environments: Record<string, { connections: Record<string, { slug: string }>; live?: boolean }> }> };

const root = new URL("..", import.meta.url).pathname;
let plain: Project;
let tailored: Project;
before(async () => {
  plain = (await import("../tilde.config.ts")).project as unknown as Project;
  tailored = (await import(join(tailoredProject(tailoredFiles, "project"), "tilde.config.ts"))).project as unknown as Project;
});

const agent = (project: Project, key: string) => project.agents.find((a) => a.key === key)!.json;
const sources = (a: Agent) => a.tools.map((t) => t.connection.slug.split("/")[0]).sort();

test("an untailored factory deploys with git alone: no optional connection is bound or used", () => {
  assert.deepEqual(plain.agents.map((a) => a.key), ["ash", "triager", "planner", "engineer", "reviewer", "monitor"]);
  const environment = plain.ontologies.factory.environments.production;
  assert.deepEqual(environment.connections, { github: { slug: "github/github", type: "github_app" } });
  assert.equal(environment.live, true);
  for (const { json } of plain.agents) {
    assert.deepEqual(json.inference, [{ alias: "default", connection: { slug: "tilde/inference" } }], json.key);
    assert.equal(json.deployment.target, "DEPLOYMENT_TARGET_HOSTED", json.key);
    // Ash runs on the ontology alone, so what it does for someone is that person's access.
    assert.deepEqual([...new Set(sources(json))], json.key === "ash" ? ["tilde_ontology"] : ["github", "tilde_ontology"], json.key);
  }
  assert.deepEqual(agent(plain, "ash").channels, [{ access: "CHANNEL_ACCESS_MODE_PUBLIC", delete: false }]);
});

test("a tailored factory binds what it connected and gives each agent that provider's tools", () => {
  assert.deepEqual(tailored.ontologies.factory.environments.production.connections, {
    github: { slug: "github/acme", type: "github_app" },
    linear: { slug: "linear/acme" },
    sentry: { slug: "sentry/acme" },
    aws: { slug: "aws/acme-prod" },
  });
  assert.deepEqual([...new Set(sources(agent(tailored, "triager")))], ["aws", "github", "linear", "sentry", "tilde_ontology"]);
  assert.deepEqual([...new Set(sources(agent(tailored, "monitor")))], ["aws", "github", "sentry", "tilde_ontology"]);
  assert.deepEqual(agent(tailored, "ash").channels.map((c) => c.connection?.slug ?? "tilde"), ["tilde", "slack/acme"]);
});

test("only the Engineer's sandbox may push, and only factory/* branches of the repositories git reaches; connected services are read", () => {
  const grant = (key: string) => {
    const sandbox = agent(tailored, key).sandbox!;
    assert.equal(sandbox.connection.slug, "tilde_sandbox/sandbox");
    // The organization's repositories and services, nothing else: the factory's own repository is not a sandbox agent's to read.
    assert.deepEqual(sandbox.egress.map((grant) => grant.connection.slug), ["github/acme", "sentry/acme", "linear/acme", "aws/acme-prod"]);
    // The services read only: writes are the agents' tools.
    assert.deepEqual(
      sandbox.egress.slice(1).map((grant) => JSON.parse(grant.configJson)),
      [{ issue_writes: false }, { mutations: [] }, { services: ["logs", "monitoring"], read_only: true }],
    );
    assert.ok(!JSON.stringify(sandbox).includes("FACTORY_REPOSITORY"));
    return { name: sandbox.name, ...(JSON.parse(sandbox.egress[0].configJson) as { repositories: string[]; push: { branches: string[] }; pull_requests: boolean }) };
  };
  // Every repository the git connection reaches: which of them the factory works on is its data.
  assert.deepEqual(grant("engineer"), { name: "factory-engineer", repositories: [], push: { branches: ["factory/*"] }, pull_requests: true });
  for (const key of ["planner", "reviewer"]) assert.deepEqual(grant(key), { name: "factory-reader", repositories: [], push: { branches: [] }, pull_requests: false });
  for (const key of ["ash", "triager", "monitor"]) assert.equal(agent(tailored, key).sandbox, undefined, key);
  // Untailored, git alone.
  for (const key of ["planner", "engineer", "reviewer"]) assert.deepEqual(agent(plain, key).sandbox!.egress.map((g) => g.slug), ["github"], key);
});

test("each stage has one agent started by its stage request, whose prompt renders a trigger the agent parses", () => {
  const taken = new Map<string, string>();
  for (const { json } of tailored.agents)
    for (const routine of json.routines) {
      const signal = routine.trigger.signal;
      if (!signal) continue;
      assert.equal(signal.connection.slug, "tilde_ontology/factory-production");
      assert.equal(signal.signalType, stageRequested.type);
      assert.deepEqual(signal.filters.map((f) => f.key), ["stage"]);
      const [stage] = signal.filters[0].values;
      assert.equal(taken.get(stage), undefined, `${stage} is started twice`);
      taken.set(stage, json.key);
      // As Tilde renders a routine's prompt from the signal's data.
      const data: Record<string, string> = { subject: "issue", key: "linear:ENG-1", stage, attempt: "2", reason: "auto" };
      const objective = routine.prompt.replace(/\{\{ (\w+) \}\}/g, (_, name: string) => data[name] ?? "");
      assert.deepEqual(parseTrigger(objective), { subject: "issue", key: "linear:ENG-1", stage, attempt: 2, reason: "auto" });
    }
  assert.deepEqual(Object.fromEntries(taken), { triage: "triager", planning: "planner", in_progress: "engineer", review: "reviewer", monitoring: "monitor" });
  assert.equal(taken.size, stages.length);
  // The Monitor's sweep is the one schedule.
  assert.deepEqual(tailored.agents.flatMap((a) => a.json.routines.filter((r) => r.trigger.cron).map((r) => [a.key, r.prompt.startsWith("<sweep>")])), [["monitor", true]]);
});

/** Every word in a prompt or skill written as code. */
function mentioned(dir: string): Set<string> {
  const words = new Set<string>();
  const walk = (path: string) => {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      if (entry.isDirectory()) walk(join(path, entry.name));
      else if (entry.name.endsWith(".md")) for (const [, word] of readFileSync(join(path, entry.name), "utf8").matchAll(/`([A-Za-z_][\w.]*)`/g)) words.add(word);
    }
  };
  walk(join(dir, "prompts"));
  walk(join(dir, "skills"));
  return words;
}

test("agents are granted every tool their prompts and skills name, and only handlers the ontology compiles", () => {
  const ir = defaultIR();
  const handlers = new Set([...ir.actions, ...ir.reads].map((h) => h.name));
  const ends: Record<string, string[]> = { triager: ["submitTriage", "attachIncident", "dismissIncident", "beginStage", "beginIncidentTriage"], planner: ["submitPlan", "beginStage"], engineer: ["submitWork", "beginStage"], reviewer: ["submitReview", "recordReview", "beginStage"], monitor: ["submitMonitoring", "watchUntil", "beginStage"], ash: ["createIssue"] };
  for (const { key, json } of tailored.agents) {
    const granted = new Set(json.tools.flatMap((t) => t.tools));
    const ontology = json.tools.filter((t) => t.connection.slug.startsWith("tilde_ontology/")).flatMap((t) => t.tools);
    for (const handler of ontology) assert.ok(handlers.has(handler), `${key} is granted ${handler}, which the ontology does not compile`);
    // The agent's code calls these around the model's run.
    for (const handler of ["getIssue", "getThreadWork", ...ends[key]]) assert.ok(granted.has(handler), `${key} needs ${handler}`);
    // Every skill the instructions send the model to is shipped with the agent.
    for (const [, skill] of readFileSync(join(root, "agents", key, "prompts/instructions.md"), "utf8").matchAll(/skills? `([a-z-]+)`/g))
      assert.ok(existsSync(join(root, "agents", key, "skills", skill, "SKILL.md")), `${key}'s instructions name the skill ${skill}, which it does not have`);
    for (const word of mentioned(join(root, "agents", key))) {
      const provider = /^(github|sentry|aws)_/.test(word);
      if (handlers.has(word) || provider) assert.ok(granted.has(word), `${key}'s prompts name \`${word}\`, which it is not granted`);
    }
  }
});

type Prompt = { name: string; variables: readonly string[]; sections: Record<string, string>; template: string; render(variables: Record<string, string | number>): string };

test("each agent declares the prompts its code renders, with the variables it fills in and the partials it includes", async () => {
  const stage = { brief: ["factory", "thread", "subject", "key", "stage", "attempt", "reason", "brief", "repository", "repositories", "submit"], reply: ["factory", "thread", "work", "message"], unsubmitted: ["key", "submit"] };
  const expected: Record<string, Record<string, string[]>> = {
    ash: { instructions: [], conversation: ["factory", "thread"] },
    triager: { instructions: [], ...stage },
    planner: { instructions: [], ...stage },
    engineer: { instructions: [], ...stage },
    reviewer: { instructions: [], ...stage },
    monitor: { instructions: [], sweep: ["factory", "thread"], ...stage },
  };
  for (const [key, prompts] of Object.entries(expected)) {
    const entry = (await import(`../agents/${key}/src/index.ts`)) as { prompts: Record<string, Prompt>; skills: { dir: string } };
    assert.deepEqual(Object.keys(entry.prompts).sort(), Object.keys(prompts).sort(), key);
    for (const [name, variables] of Object.entries(prompts)) {
      const prompt = entry.prompts[name];
      assert.equal(prompt.name, name, key);
      assert.deepEqual([...prompt.variables].sort(), [...variables].sort(), `${key}'s ${name}`);
      // Every partial is inlined: no include is left in what the model reads.
      const text = prompt.render(Object.fromEntries(variables.map((v) => [v, `<${v}>`])));
      assert.ok(!text.includes("{{"), `${key}'s ${name} leaves ${/\{\{[^}]*\}\}/.exec(text)?.[0]}`);
    }
    assert.ok(existsSync(entry.skills.dir), key);
  }
});
