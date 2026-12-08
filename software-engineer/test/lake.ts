// The ontology's models run for real, without Tilde: an in-process Postgres (PGlite) holding the
// raw tables ducktail would fill, each model's SQL as the build compiled it (the IR's full,
// non-incremental form) and every object's table as Tilde derives one (a column per property id:
// the source's values, and the owned ones actions set). Ontologies run on Tilde Cloud only; this
// checks that the SQL executes and decides what lifecycle.ts says, not how ducktail schedules it.
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

type Property = { name: string; id: string | null; type: string; owned: boolean; map: string | null; default: unknown };
type IR = {
  models: { id: string; name: string; sql: { full: string }; depends_on: string[] }[];
  objects: { name: string; id: string; key: string; source: string | null; properties: Property[] }[];
  actions: { name: string }[];
  reads: { name: string }[];
};

/** The ontology evaluated as the template has it: what `task ontology:ir` wrote. */
export const defaultIR = (): IR => JSON.parse(readFileSync(join(root, "build/ontology.ir.json"), "utf8"));

/**
 * A copy of the project with each of `files` (project path -> fixture path) in place of its own:
 * a tailored factory, with every optional connection and monitoring provider set up. Test files
 * run side by side: each names its own copy.
 */
export function tailoredProject(files: Record<string, string>, name: string): string {
  const copy = join(root, "build", `tailored-${name}`);
  rmSync(copy, { recursive: true, force: true });
  mkdirSync(join(copy, "ontologies"), { recursive: true });
  const source = (path: string) => !/node_modules|\.tilde|\/spaces(\/|$)|\/dist(\/|$)/.test(path);
  for (const entry of ["ontologies/factory", "agents", "lib", "connections.ts", "tilde.config.ts"]) cpSync(join(root, entry), join(copy, entry), { recursive: true, filter: source });
  for (const [path, fixture] of Object.entries(files)) cpSync(join(root, fixture), join(copy, path));
  // The copy resolves packages as the project does.
  symlinkSync(join(root, "ontologies/factory/node_modules"), join(copy, "ontologies/factory/node_modules"));
  symlinkSync(join(root, "node_modules"), join(copy, "node_modules"));
  cpSync(join(root, "ontologies/factory/package.json"), join(copy, "ontologies/factory/package.json"));
  return copy;
}

/** The tailored fixtures, by the project file each replaces. */
export const tailored = { "connections.ts": "test/fixtures/tailored/connections.ts", "ontologies/factory/sources/monitoring.ts": "test/fixtures/tailored/monitoring.ts" };

/** The ontology of a project copy, evaluated by the installed @trytilde/ontology as `tilde deploy` does. */
export const evaluate = (project: string): IR =>
  JSON.parse(execFileSync(join(root, "ontologies/factory/node_modules/.bin/tilde-ontology-build"), ["ir", "."], { cwd: join(project, "ontologies/factory"), encoding: "utf8", maxBuffer: 64 << 20 }));

const snake = (name: string) => name.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const column = (p: Property) => p.id ?? snake(p.name);
function pgType(type: string): string {
  if (type.startsWith("array<")) return `${pgType(type.slice(6, -1))}[]`;
  if (type === "int") return "bigint";
  if (type === "float") return "double precision";
  if (type === "bool") return "boolean";
  if (type === "timestamp") return "timestamptz";
  return type === "date" ? "date" : "text";
}

export type Row = Record<string, unknown>;

/** A lake over an IR. Fill raw tables, set what actions would have set, then `run()` every model. */
export async function lake(ir: IR) {
  const db = await PGlite.create();
  const raws = new Set<string>();
  for (const m of ir.models) {
    for (const [name] of m.sql.full.matchAll(/"(raw_[a-z0-9_]+)"/g)) raws.add(name.replaceAll('"', ""));
    for (const [, pipeline, stream] of m.sql.full.matchAll(/\{\{changes:src:([a-z_]+)\.([a-z_]+)\}\}/g)) raws.add(`raw_${pipeline}__${stream}`);
  }
  for (const raw of raws) await db.exec(`CREATE TABLE "${raw}" (_key jsonb, _op text, _pos bigserial, _seq bigint, _source_ts timestamptz, _headers jsonb, _ingested_at timestamptz DEFAULT now(), payload jsonb)`);

  const objects = new Map(ir.objects.map((o) => [o.id, o]));
  const models = new Map(ir.models.map((m) => [m.name, m]));
  // Models before the objects sourced from them, objects before the models that read them.
  const order: string[] = [];
  const seen = new Set<string>();
  const visit = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    const object = objects.get(id);
    if (object) {
      if (object.source) visit(object.source.replace(/^model:/, ""));
    } else for (const dep of models.get(id)?.depends_on ?? []) if (dep.startsWith("model:")) visit(dep.slice(6));
    order.push(id);
  };
  for (const id of [...models.keys(), ...objects.keys()]) visit(id);

  const owned = new Map<string, Map<string, Row>>();
  const created = new Map<string, Row[]>();
  const literal = (value: unknown, type: string): string =>
    value === null || value === undefined ? `NULL::${type}` : Array.isArray(value) ? `ARRAY[${value.map((v) => `'${String(v).replaceAll("'", "''")}'`).join(", ")}]::${type}` : `'${String(value).replaceAll("'", "''")}'::${type}`;

  async function buildObject(id: string) {
    const o = objects.get(id)!;
    const key = column(o.properties.find((p) => p.name === o.key)!);
    await db.exec(`DROP TABLE IF EXISTS "${id}" CASCADE`);
    if (o.source) {
      // An owned value nobody set is its default, as Tilde's object tables have it.
      const cols = o.properties.map((p) => (p.owned ? `${literal(p.default, pgType(p.type))} AS "${column(p)}"` : `(${p.map}) AS "${column(p)}"`));
      await db.exec(`CREATE TABLE "${id}" AS SELECT ${cols.join(", ")} FROM "${o.source.replace(/^model:/, "")}"`);
      for (const [k, values] of owned.get(id) ?? []) {
        const sets = Object.entries(values).map(([name, value]) => {
          const p = o.properties.find((x) => x.name === name);
          if (!p?.owned) throw new Error(`${o.name}.${name} is not an owned property`);
          return `"${column(p)}" = ${literal(value, pgType(p.type))}`;
        });
        await db.exec(`UPDATE "${id}" SET ${sets.join(", ")} WHERE "${key}" = ${literal(k, "text")}`);
      }
    } else {
      await db.exec(`CREATE TABLE "${id}" (${o.properties.map((p) => `"${column(p)}" ${pgType(p.type)}`).join(", ")})`);
      for (const row of created.get(id) ?? []) {
        const props = o.properties.filter((p) => p.name in row);
        await db.exec(`INSERT INTO "${id}" (${props.map((p) => `"${column(p)}"`).join(", ")}) VALUES (${props.map((p) => literal(row[p.name], pgType(p.type))).join(", ")})`);
      }
    }
  }

  return {
    /** A delivery into a raw stream (`raw_<pipeline>__<stream>`): `_key` `{"id": key}` as the
     * sync kinds and keyed webhooks write it (NULL without one), `op` `d` for a removal. */
    async deliver(raw: string, payload: unknown, key?: string, op = "u") {
      if (!raws.has(raw)) throw new Error(`no model reads ${raw}`);
      await db.query(`INSERT INTO "${raw}" (_key, _op, payload) VALUES ($1, $2, $3)`, [key === undefined ? null : JSON.stringify({ id: key }), op, JSON.stringify(payload)]);
    },
    /** What an action set on a sourced object, by API property name. */
    set(object: string, key: string, values: Row) {
      const of = owned.get(object) ?? new Map<string, Row>();
      of.set(key, { ...of.get(key), ...values });
      owned.set(object, of);
    },
    /** An ontology-owned object an action created. */
    create(object: string, row: Row) {
      created.set(object, [...(created.get(object) ?? []), row]);
    },
    /** Run every model and derive every object's table, in dependency order. */
    async run() {
      for (const id of order) {
        if (objects.has(id)) {
          await buildObject(id);
          continue;
        }
        const model = models.get(id)!;
        await db.exec(`DROP TABLE IF EXISTS "${model.name}" CASCADE`);
        // Tilde's change capture of its own registry rows is ducktail's: here the current rows are the raw ones.
        const sql = model.sql.full.includes("{{") ? `SELECT _key::text AS key, payload FROM "${[...model.sql.full.matchAll(/\{\{changes:src:([a-z_]+)\.([a-z_]+)\}\}/g)].map((m) => `raw_${m[1]}__${m[2]}`)[0]}"` : model.sql.full;
        try {
          await db.exec(`CREATE TABLE "${model.name}" AS ${sql}`);
        } catch (error) {
          throw new Error(`model ${model.name}: ${error instanceof Error ? error.message : error}`);
        }
      }
    },
    async rows<T = Row>(sql: string, ...params: unknown[]): Promise<T[]> {
      return (await db.query<T>(sql, params)).rows;
    },
    close: () => db.close(),
  };
}
