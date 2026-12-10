/**
 * The Tilde project: `tilde deploy` from this folder applies every agent in `agents/` together.
 * Each agent is its own folder there and declares itself (`agents/<key>/src/index.ts`, or
 * `agents/<key>/main.py` for a Python agent); nothing lists them here.
 *
 * On Tilde Cloud, name the team new agents belong to: `defineProject({ team: "engineering" })`.
 * Without one they belong to the team you deploy as (or `tilde deploy --team <name>`).
 */
import { defineProject } from "@trytilde/iac";

export const project = defineProject();
