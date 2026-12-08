/** @jsxImportSource react */
// How the trackers read (`saveMappings`): the labels that mean each type and severity, per
// tracker, and what Linear's priorities and workflow states mean. Only what changed is saved.
import { type ReactNode } from "react";
import { severities, states } from "../../lifecycle.ts";
import { Body, ChipList, SaveBar, useForm } from "./controls.tsx";

export type MappingRow = { key: string; tracker: string; kind: string; value: string; labels: string[]; means: string | null };

const trackerNames: Record<string, string> = { github: "GitHub", linear: "Linear" };
const priorityNames: Record<string, string> = { "1": "Urgent (1)", "2": "High (2)", "3": "Medium (3)", "4": "Low (4)" };

export function MappingsForm({ initial, onSave }: { initial: MappingRow[]; onSave(changed: MappingRow[]): Promise<string> }) {
  const state = useForm(initial, (form) => onSave(form.filter((row, i) => JSON.stringify(row) !== JSON.stringify(initial[i]))));
  const { form } = state;
  const update = (key: string, patch: Partial<MappingRow>) => state.set(form.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  const rows = (tracker: string, kind: string) => form.filter((r) => r.tracker === tracker && r.kind === kind);
  return (
    <form aria-label="How trackers read" className="flex min-h-0 flex-1 flex-col" onSubmit={state.submit}>
      <Body>
        <header className="space-y-1">
          <h2 className="text-sm font-semibold">How trackers read</h2>
          <p className="text-tilde-muted">An issue takes the first type, and the highest severity, one of its labels names; the Triager settles the rest. Label names compare case-insensitively.</p>
        </header>
        {["github", "linear"].map((tracker) => (
          <section key={tracker} aria-label={trackerNames[tracker]} className="space-y-3 rounded-tilde border border-tilde-line bg-tilde-surface p-3">
            <h3 className="text-sm font-semibold">{trackerNames[tracker]}</h3>
            {(["type", "severity"] as const).map((kind) => (
              <Table key={kind} title={kind === "type" ? "Labels that set the type" : "Labels that set the severity"}>
                {rows(tracker, kind).map((row) => (
                  <Row key={row.key} name={row.value}>
                    <ChipList label={`${trackerNames[tracker]} labels for ${row.value}`} values={row.labels} placeholder="label, Enter" lower onChange={(labels) => update(row.key, { labels })} />
                  </Row>
                ))}
              </Table>
            ))}
            {tracker === "linear" && (
              <>
                <Table title="Priority, when no label sets the severity">
                  {rows("linear", "priority").map((row) => (
                    <Row key={row.key} name={priorityNames[row.value] ?? row.value}>
                      <Choice label={`Severity for Linear priority ${row.value}`} value={row.means} options={severities} onChange={(means) => update(row.key, { means })} />
                    </Row>
                  ))}
                </Table>
                <Table title="Where an issue stands, by its workflow state">
                  {rows("linear", "state").map((row) => (
                    <Row key={row.key} name={row.value}>
                      <Choice label={`State for Linear ${row.value}`} value={row.means} options={states} onChange={(means) => update(row.key, { means })} />
                    </Row>
                  ))}
                </Table>
              </>
            )}
          </section>
        ))}
      </Body>
      <SaveBar said={state.said} dirty={state.dirty} onDiscard={state.discard} />
    </form>
  );
}

function Table({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <p className="font-medium">{title}</p>
      <div className="divide-y divide-tilde-line/60">{children}</div>
    </div>
  );
}

function Row({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="grid items-center gap-3 py-1 md:grid-cols-[8rem_1fr]">
      <span className="font-mono text-[11px]">{name}</span>
      {children}
    </div>
  );
}

function Choice({ label, value, options, onChange }: { label: string; value: string | null; options: readonly string[]; onChange(value: string): void }) {
  return (
    <select aria-label={label} className="tilde-input h-7 w-40" value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  );
}
