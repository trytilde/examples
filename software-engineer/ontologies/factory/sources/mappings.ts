// How a tracker's own vocabulary reads in the factory, in SQL: the factory's tracker mappings
// (factory.ts `TrackerMapping`: the defaults and what was saved over them) as a relation a
// tracker's model names `m`, and the expressions that type and rate an issue by its labels. A
// saved mapping reaches every issue of the tracker on the next run, with no deploy.
import type { ModelSqlCtx, Sql } from "@trytilde/ontology";
import { sql } from "@trytilde/ontology";
import { TrackerMapping } from "../factory.ts";
import { issueTypes } from "../lifecycle.ts";
import { raw } from "../lib.ts";

/** One tracker's mappings now: `kind`, `value`, `labels` (lower case) and `means`. */
export const mappingsOf = (ref: ModelSqlCtx["ref"], tracker: "github" | "linear"): Sql =>
  sql`SELECT kind, value, ARRAY(SELECT lower(l) FROM unnest(coalesce(labels, default_labels)) AS l) AS labels, coalesce(means, default_means) AS means
FROM ${ref(TrackerMapping)} WHERE tracker = ${raw(`'${tracker}'`)}`;

const typeOrder = `ARRAY[${issueTypes.map((t) => `'${t}'`).join(", ")}]`;

/** The type (the first in lifecycle order) or severity (the highest) one of `labels` names, by the mappings `m`; NULL when none. */
export const labelled = (kind: "type" | "severity", labels: string): Sql =>
  raw(`(SELECT m.value FROM m WHERE m.kind = '${kind}' AND m.labels && ${labels} ORDER BY ${kind === "type" ? `array_position(${typeOrder}, m.value)` : "m.value"} LIMIT 1)`);

/** The label that typed an issue, for showing where its type came from. */
export const typeLabel = (labels: string): Sql => raw(`(SELECT l FROM unnest(${labels}) AS l WHERE EXISTS (SELECT 1 FROM m WHERE m.kind = 'type' AND l = ANY(m.labels)) LIMIT 1)`);

/** What Linear's `kind` (`priority`, `state`) `value` means, by the mappings `m`. */
export const means = (kind: "priority" | "state", value: string): Sql => raw(`(SELECT m.means FROM m WHERE m.kind = '${kind}' AND m.value = ${value})`);
