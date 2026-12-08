/** @jsxImportSource react */
// The repositories the factory works on (`saveRepository`, `removeRepository`): what each one is,
// the commands the agents install, test and lint it with in a sandbox, its dev server, and which
// Sentry projects and CloudWatch alarms are its. One repository is edited and saved at a time.
import { useState } from "react";
import { cx } from "../shared/ui.tsx";
import { Body, ChipList, Field, SaveBar, useForm } from "./controls.tsx";

export type RepositoryFields = {
  fullName: string;
  defaultBranch: string;
  project: string;
  description: string;
  install: string[];
  test: string[];
  lint: string[];
  devServerCommand: string;
  devServerPort: number | null;
  devServerReadyPath: string;
  sentryProjects: string[];
  alarmPrefixes: string[];
};

export const blankRepository: RepositoryFields = {
  fullName: "",
  defaultBranch: "main",
  project: "",
  description: "",
  install: [],
  test: [],
  lint: [],
  devServerCommand: "",
  devServerPort: null,
  devServerReadyPath: "",
  sentryProjects: [],
  alarmPrefixes: [],
};

export function RepositoriesView({ repositories, onSave, onRemove }: { repositories: RepositoryFields[]; onSave(repository: RepositoryFields): Promise<string>; onRemove(fullName: string): Promise<string> }) {
  // The repository open in the editor, by name; "" is a new one.
  const [open, setOpen] = useState<string | null>(repositories[0]?.fullName ?? null);
  const current = open === null ? null : (repositories.find((r) => r.fullName === open) ?? (open === "" ? blankRepository : null));
  return (
    <div className="flex min-h-0 flex-1">
      <nav aria-label="Repositories" className="flex w-56 shrink-0 flex-col gap-1 overflow-y-auto border-r border-tilde-line p-2">
        {repositories.map((r) => (
          <button key={r.fullName} type="button" aria-current={r.fullName === open} className={cx("truncate rounded px-2 py-1 text-left font-mono text-[11px]", r.fullName === open ? "bg-tilde-line/60 font-semibold" : "hover:bg-tilde-line/40")} onClick={() => setOpen(r.fullName)}>
            {r.fullName}
          </button>
        ))}
        {!repositories.length && <p className="px-2 py-1 text-tilde-muted">No repositories yet.</p>}
        <button type="button" className="mt-1 rounded px-2 py-1 text-left text-tilde-accent hover:bg-tilde-line/40" onClick={() => setOpen("")}>
          + Add repository
        </button>
      </nav>
      {current ? (
        <RepositoryForm
          // What was saved elsewhere replaces a form nobody has touched.
          key={`${open}:${JSON.stringify(current)}`}
          initial={current}
          isNew={open === ""}
          onSave={async (form) => {
            const said = await onSave(form);
            setOpen(form.fullName);
            return said;
          }}
          onRemove={async () => {
            const said = await onRemove(current.fullName);
            setOpen(null);
            return said;
          }}
        />
      ) : (
        <p className="p-4 text-tilde-muted">Choose a repository, or add one.</p>
      )}
    </div>
  );
}

function RepositoryForm({ initial, isNew, onSave, onRemove }: { initial: RepositoryFields; isNew: boolean; onSave(form: RepositoryFields): Promise<string>; onRemove(): Promise<string> }) {
  const state = useForm(initial, onSave);
  const [removing, setRemoving] = useState("");
  const { form } = state;
  const set = (patch: Partial<RepositoryFields>) => state.set({ ...form, ...patch });
  const badName = !/^[\w.-]+\/[\w.-]+$/.test(form.fullName);
  return (
    <form aria-label={isNew ? "New repository" : form.fullName} className="flex min-h-0 flex-1 flex-col" onSubmit={state.submit}>
      <Body>
        <section className="grid gap-4 rounded-tilde border border-tilde-line bg-tilde-surface p-3 md:grid-cols-2">
          <Field label="Repository" hint="owner/name at the git forge">
            <input className="tilde-input h-7 w-full font-mono" value={form.fullName} disabled={!isNew} onChange={(e) => set({ fullName: e.target.value.trim() })} />
          </Field>
          <Field label="Default branch">
            <input className="tilde-input h-7 w-full font-mono" value={form.defaultBranch} onChange={(e) => set({ defaultBranch: e.target.value.trim() })} />
          </Field>
          <Field label="Project" hint="A product or team several repositories belong to; the board groups by it.">
            <input className="tilde-input h-7 w-full" value={form.project} onChange={(e) => set({ project: e.target.value })} />
          </Field>
          <Field label="What it is" hint="A sentence, for agents choosing where an issue belongs.">
            <input className="tilde-input h-7 w-full" value={form.description} onChange={(e) => set({ description: e.target.value })} />
          </Field>
        </section>
        <section aria-label="Commands" className="space-y-3 rounded-tilde border border-tilde-line bg-tilde-surface p-3">
          <p className="text-tilde-muted">Shell commands the agents run from the repository's root in their sandbox. None: the agent finds out from the README and CI.</p>
          {(["install", "test", "lint"] as const).map((step) => (
            <div key={step} className="space-y-1">
              <p className="font-medium capitalize">{step}</p>
              <ChipList label={`${step} commands`} values={form[step]} placeholder="pnpm install --frozen-lockfile, Enter" onChange={(values) => set({ [step]: values })} />
            </div>
          ))}
          <div className="grid gap-4 md:grid-cols-[1fr_6rem_10rem]">
            <Field label="Dev server" hint="How to run it to reproduce a bug or look at a change.">
              <input className="tilde-input h-7 w-full font-mono" value={form.devServerCommand} onChange={(e) => set({ devServerCommand: e.target.value })} />
            </Field>
            <Field label="Port">
              <input type="number" min={1} max={65535} className="tilde-input h-7 w-full" value={form.devServerPort ?? ""} onChange={(e) => set({ devServerPort: e.target.value ? Number(e.target.value) : null })} />
            </Field>
            <Field label="Ready at">
              <input className="tilde-input h-7 w-full font-mono" placeholder="/healthz" value={form.devServerReadyPath} onChange={(e) => set({ devServerReadyPath: e.target.value })} />
            </Field>
          </div>
        </section>
        <section aria-label="Monitoring" className="space-y-3 rounded-tilde border border-tilde-line bg-tilde-surface p-3">
          <p className="text-tilde-muted">Which incidents are this repository's.</p>
          <div className="space-y-1">
            <p className="font-medium">Sentry projects</p>
            <ChipList label="Sentry projects" values={form.sentryProjects} placeholder="acme-api, Enter" lower onChange={(sentryProjects) => set({ sentryProjects })} />
          </div>
          <div className="space-y-1">
            <p className="font-medium">CloudWatch alarm prefixes</p>
            <ChipList label="Alarm prefixes" values={form.alarmPrefixes} placeholder="api-, Enter" onChange={(alarmPrefixes) => set({ alarmPrefixes })} />
          </div>
        </section>
        {!isNew && (
          <p>
            <button
              type="button"
              className="text-tilde-critical hover:underline"
              onClick={() => onRemove().then(setRemoving, (error: Error) => setRemoving(error.message))}
            >
              Stop working on {form.fullName}
            </button>
            {removing && <span className="ml-2 text-tilde-muted">{removing}</span>}
          </p>
        )}
      </Body>
      <SaveBar said={state.said} dirty={state.dirty || isNew} blocked={badName || !form.defaultBranch} onDiscard={state.discard} saveLabel={isNew ? "Add" : "Save"} />
    </form>
  );
}
