/** @jsxImportSource react */
// Settings: everything a team tunes while the factory runs, all of it the ontology's data, so a
// change applies at once with no deploy. Four sections, each saved on its own: how work starts (./rules.tsx, `saveSettings`),
// the repositories (./repositories.tsx), how the trackers read (./mappings.tsx) and the factory
// itself (./factory.tsx). `Settings` is the space: it reads `watchFactory`.
import { removeRepository, saveFactory, saveMappings, saveRepository, saveSettings, watchFactory } from "@tilde/contract";
import { ErrorNote, useAction } from "@trytilde/spaces";
import { useState } from "react";
import { type StageRule, stages } from "../../lifecycle.ts";
import { useLive } from "../shared/live.ts";
import { Segmented } from "../shared/toolbar.tsx";
import { Shell } from "../shared/ui.tsx";
import { FactoryForm } from "./factory.tsx";
import { MappingsForm } from "./mappings.tsx";
import type { FactorySettings } from "./presets.ts";
import { RepositoriesView } from "./repositories.tsx";
import { RulesForm } from "./rules.tsx";

export const title = "Settings";

type Section = "rules" | "repositories" | "trackers" | "factory";
const sections: { value: Section; label: string }[] = [
  { value: "rules", label: "How work starts" },
  { value: "repositories", label: "Repositories" },
  { value: "trackers", label: "Trackers" },
  { value: "factory", label: "Factory" },
];

/** What an action's run said, for a section's footer; a failure throws its message. */
async function said(run: Promise<{ status: string; error?: string }>, failed: string): Promise<string> {
  const done = await run;
  if (done.status === "failed") throw new Error(done.error ?? failed);
  return done.status === "pending_approval" ? "Sent for approval." : "Saved.";
}

export default function Settings() {
  const factory = useLive(watchFactory, { input: {} });
  const [section, setSection] = useState<Section>("rules");
  const actions = { rules: useAction(saveSettings), factory: useAction(saveFactory), repository: useAction(saveRepository), remove: useAction(removeRepository), mappings: useAction(saveMappings) };
  const data = factory.last;
  if (!data)
    return (
      <Shell title={title} live={factory.live}>
        {factory.error ? (
          <div className="p-4">
            <ErrorNote error={factory.error} />
          </div>
        ) : (
          <p className="p-4 text-tilde-muted">Loading…</p>
        )}
      </Shell>
    );
  const rules = Object.fromEntries(data.rules.map((r) => [r.stage, { autoStart: r.autoStart, who: r.who as StageRule["who"], allowed: r.allowed, triggerLabels: r.triggerLabels }])) as FactorySettings;
  if (stages.some((s) => !rules[s])) return <Shell title={title} live={factory.live}><p className="p-4 text-tilde-muted">The factory's stages have not loaded yet.</p></Shell>;
  const fields = { name: data.name, issuePrefix: data.issuePrefix, autoStartFrom: data.autoStartFrom ?? null, monitoringWindowHours: data.monitoringWindowHours, linearTeams: data.linearTeams };
  const repositories = data.repositories.map((r) => ({
    fullName: r.fullName,
    defaultBranch: r.defaultBranch,
    project: r.project ?? "",
    description: r.description ?? "",
    install: r.install,
    test: r.test,
    lint: r.lint,
    devServerCommand: r.devServerCommand ?? "",
    devServerPort: r.devServerPort === undefined ? null : Number(r.devServerPort),
    devServerReadyPath: r.devServerReadyPath ?? "",
    sentryProjects: r.sentryProjects,
    alarmPrefixes: r.alarmPrefixes,
  }));
  const mappings = data.mappings.map((m) => ({ key: m.key, tracker: m.tracker, kind: m.kind, value: m.value, labels: m.labels, means: m.means ?? null }));
  const optional = (text: string) => text.trim() || undefined;
  return (
    <Shell title={title} live={factory.live}>
      <div className="flex shrink-0 items-center border-b border-tilde-line px-3 py-1.5">
        <Segmented label="Settings section" value={section} options={sections} onChange={(value) => setSection(value as Section)} />
      </div>
      {section === "rules" && (
        <RulesForm
          // What was saved elsewhere replaces a form nobody has touched.
          key={JSON.stringify(rules)}
          initial={rules}
          identities={data.identities}
          onSave={(form) => said(actions.rules.run({ key: "factory", input: { rules: stages.map((stage) => ({ stage, ...form[stage] })) } }), "The settings were not saved")}
        />
      )}
      {section === "repositories" && (
        <RepositoriesView
          repositories={repositories}
          onSave={(r) =>
            said(
              actions.repository.run({
                key: "factory",
                input: {
                  ...r,
                  project: optional(r.project),
                  description: optional(r.description),
                  devServerCommand: optional(r.devServerCommand),
                  devServerPort: r.devServerPort === null ? undefined : BigInt(r.devServerPort),
                  devServerReadyPath: optional(r.devServerReadyPath),
                },
              }),
              "The repository was not saved",
            )
          }
          onRemove={(fullName) => said(actions.remove.run({ key: "factory", input: { fullName } }), "The repository was not removed")}
        />
      )}
      {section === "trackers" && (
        <MappingsForm
          key={JSON.stringify(mappings)}
          initial={mappings}
          onSave={(changed) =>
            said(actions.mappings.run({ key: "factory", input: { mappings: changed.map((m) => (m.kind === "type" || m.kind === "severity" ? { key: m.key, labels: m.labels } : { key: m.key, means: m.means ?? undefined })) } }), "The mappings were not saved")
          }
        />
      )}
      {section === "factory" && (
        <FactoryForm
          key={JSON.stringify(fields)}
          initial={fields}
          onSave={(form) => said(actions.factory.run({ key: "factory", input: { ...form, name: form.name.trim(), autoStartFrom: form.autoStartFrom ?? "", monitoringWindowHours: BigInt(form.monitoringWindowHours) } }), "The factory was not saved")}
        />
      )}
    </Shell>
  );
}
