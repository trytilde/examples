// The rows the factory's settings are kept on, as reference data: shipped with each version,
// loaded by every rollout, read as each record's current state. They hold keys and defaults
// only: the one Factory, each stage's default start rule, and each tracker mapping's default.
// What people and agents save (factory.ts `saveFactory`, `saveSettings`, `saveMappings`) is the
// objects' own data, kept across deploys, and wins over these. A record dropped from a list is
// not deleted.
import { rows, source } from "@trytilde/ontology";
import { z } from "zod";
import { defaultMappings, defaultRules } from "../defaults.ts";
import { stages } from "../lifecycle.ts";

/** The one view instance settings and Tilde-made issues live in. */
export const FACTORY_KEY = "factory";

// Not `reference`: that is the id of the issue reference object (generated models share the namespace).
export const reference = source("config", {
  from: rows(),
  streams: {
    factory: {
      schema: z.looseObject({ key: z.string() }),
      key: "key",
      rows: [{ key: FACTORY_KEY }],
    },
    stage_defaults: {
      schema: z.looseObject({ stage: z.string() }),
      key: "stage",
      rows: stages.map((stage) => ({ stage, ...defaultRules[stage] })),
    },
    tracker_mappings: {
      schema: z.looseObject({ key: z.string() }),
      key: "key",
      rows: defaultMappings,
    },
  },
});

export const factoryCurrent = reference.factory;
export const stageDefaultsCurrent = reference.stage_defaults;
export const trackerMappingsCurrent = reference.tracker_mappings;
