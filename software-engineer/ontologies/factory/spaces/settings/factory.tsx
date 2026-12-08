/** @jsxImportSource react */
// The factory's own settings (`saveFactory`): its name, the prefix of the issues made in Tilde,
// from when work starts by itself, how long the Monitor watches a merged change, and which
// Linear teams it takes issues from.
import { Body, ChipList, Field, SaveBar, useForm } from "./controls.tsx";

export type FactoryFields = { name: string; issuePrefix: string; autoStartFrom: string | null; monitoringWindowHours: number; linearTeams: string[] };

/** An RFC 3339 time as a `datetime-local` value (UTC), and back. */
const local = (iso: string | null) => (iso ? iso.slice(0, 16) : "");
const utc = (value: string) => (value ? `${value}:00Z` : null);

export function FactoryForm({ initial, onSave }: { initial: FactoryFields; onSave(form: FactoryFields): Promise<string> }) {
  const state = useForm(initial, onSave);
  const { form } = state;
  const set = (patch: Partial<FactoryFields>) => state.set({ ...form, ...patch });
  const badPrefix = !/^[A-Z][A-Z0-9]{1,9}$/.test(form.issuePrefix);
  return (
    <form aria-label="The factory" className="flex min-h-0 flex-1 flex-col" onSubmit={state.submit}>
      <Body>
        <header className="space-y-1">
          <h2 className="text-sm font-semibold">The factory</h2>
          <p className="text-tilde-muted">What the factory is called, how its own issues are keyed, and when it starts work by itself. Changes apply at once.</p>
        </header>
        <section className="grid gap-4 rounded-tilde border border-tilde-line bg-tilde-surface p-3 md:grid-cols-2">
          <Field label="Name" hint="How the agents speak of it.">
            <input className="tilde-input h-7 w-full" value={form.name} onChange={(e) => set({ name: e.target.value })} />
          </Field>
          <Field label="Issue prefix" hint={badPrefix ? "Two to ten capital letters or digits, starting with a letter." : `New issues made on the board or by Ash are ${form.issuePrefix}-1, ${form.issuePrefix}-2…`}>
            <input className="tilde-input h-7 w-32 font-mono" value={form.issuePrefix} onChange={(e) => set({ issuePrefix: e.target.value.toUpperCase() })} />
          </Field>
          <Field label="Work starts by itself from (UTC)" hint="Nothing created earlier starts by itself, so a backlog waits for a person. Empty: nothing starts by itself yet.">
            <input type="datetime-local" className="tilde-input h-7" value={local(form.autoStartFrom)} onChange={(e) => set({ autoStartFrom: utc(e.target.value) })} />
          </Field>
          <Field label="Monitoring window (hours)" hint="How long the Monitor watches a merged change before the issue is done.">
            <input type="number" min={1} max={720} className="tilde-input h-7 w-24" value={form.monitoringWindowHours} onChange={(e) => set({ monitoringWindowHours: Number(e.target.value) })} />
          </Field>
          <div className="space-y-1 md:col-span-2">
            <p className="font-medium">Linear teams</p>
            <ChipList label="Linear teams" values={form.linearTeams} placeholder="ENG, Enter (none: every team)" lower onChange={(linearTeams) => set({ linearTeams })} />
          </div>
        </section>
      </Body>
      <SaveBar said={state.said} dirty={state.dirty} blocked={badPrefix || !form.name.trim() || !(form.monitoringWindowHours >= 1)} onDiscard={state.discard} />
    </form>
  );
}
