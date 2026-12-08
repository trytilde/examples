/** @jsxImportSource react */
// How the factory's work starts, by stage (./presets.ts): one form; a preset fills it in one
// click, and nothing changes until it is saved (`saveSettings`).
import { type Stage, type StageRule, stages } from "../../lifecycle.ts";
import { lifecycleAgents, stageLabel, stages as columns } from "../shared/factory.tsx";
import { cx } from "../shared/ui.tsx";
import { AddInput, Body, Chips, SaveBar, useForm } from "./controls.tsx";
import { type FactorySettings, presets, stageAgents } from "./presets.ts";

export function RulesForm({ initial, identities = [], onSave }: { initial: FactorySettings; identities?: string[]; onSave(form: FactorySettings): Promise<string> }) {
  const state = useForm(initial, onSave);
  const { form } = state;
  const nobody = stages.some((s) => form[s].who === "restricted" && !form[s].allowed.length);
  const update = (id: Stage, patch: Partial<StageRule>) => state.set({ ...form, [id]: { ...form[id], ...patch } });
  return (
    <form aria-label="How work starts" className="flex min-h-0 flex-1 flex-col" onSubmit={state.submit}>
      <Body>
        <header className="space-y-1">
          <h2 className="text-sm font-semibold">How work starts</h2>
          <p className="text-tilde-muted">
            Each stage an issue moves through has an agent. Choose whether it starts by itself, whose issues and labels may start it, and which labels start it from GitHub or Linear. Anyone on the board can always press Start on a card.
          </p>
        </header>

        <section aria-label="Presets" className="grid gap-2 sm:grid-cols-3">
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              className="space-y-1 rounded-tilde border border-tilde-line bg-tilde-surface p-3 text-left hover:border-tilde-accent/60"
              onClick={() => state.set(p.apply(form), `Applied “${p.label}”. Review it, then save.`)}
            >
              <span className="block font-semibold">
                Use preset: <span className="text-tilde-accent">{p.label}</span>
              </span>
              <span className="block text-tilde-muted">{p.description}</span>
            </button>
          ))}
        </section>

        <datalist id="factory-identities">
          {identities.map((i) => (
            <option key={i} value={i} />
          ))}
        </datalist>
        {stages.map((s) => (
          <StageCard key={s} id={s} value={form[s]} onChange={(patch) => update(s, patch)} />
        ))}
      </Body>
      <SaveBar said={state.said} dirty={state.dirty} blocked={nobody} onDiscard={state.discard} />
    </form>
  );
}

function StageCard({ id, value, onChange }: { id: Stage; value: StageRule; onChange(patch: Partial<StageRule>): void }) {
  const label = stageLabel(id);
  const agent = lifecycleAgents.find((a) => a.stage === id)!;
  const hint = columns.find((c) => c.id === id)!.hint;
  const name = `who-${id}`;
  const lower = (text: string) => text.trim().toLowerCase();
  return (
    <fieldset aria-label={label} className="grid gap-x-6 gap-y-3 rounded-tilde border border-tilde-line bg-tilde-surface p-3 md:grid-cols-[13rem_1fr]">
      <div className="space-y-1">
        <legend className="text-sm font-semibold">{label}</legend>
        <p className="text-tilde-muted">{hint}</p>
        <p className="flex items-center gap-1.5 pt-1" title={stageAgents[id]}>
          <span className="text-tilde-muted">Agent</span>
          <span className="rounded-full bg-tilde-line/60 px-1.5 font-medium">{agent.name}</span>
        </p>
        <p className="text-[11px] text-tilde-muted">{stageAgents[id]}</p>
      </div>
      <div className="space-y-3">
        <label className="flex items-start gap-2">
          <input type="checkbox" role="switch" className="peer sr-only" checked={value.autoStart} onChange={(e) => onChange({ autoStart: e.target.checked })} />
          <span
            aria-hidden="true"
            className={cx(
              "mt-px flex h-4 w-7 shrink-0 items-center rounded-full p-0.5 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-tilde-accent/50",
              value.autoStart ? "justify-end bg-tilde-accent" : "justify-start bg-tilde-line",
            )}
          >
            <span className="size-3 rounded-full bg-white shadow" />
          </span>
          <span>
            <span className="block font-medium">Start automatically</span>
            <span className="block text-tilde-muted">
              {value.autoStart
                ? `Starts as soon as an issue waits for ${label}${value.who === "restricted" ? ", if an allowed identity reported it or added a trigger label" : ""}.`
                : "Waits for a person to press Start, or for a trigger label."}
            </span>
          </span>
        </label>

        <div className="space-y-1.5">
          <p className="font-medium">Whose issues and labels start it</p>
          <div className="flex flex-wrap gap-3">
            {(["anyone", "restricted"] as const).map((who) => (
              <label key={who} className="inline-flex items-center gap-1.5">
                <input type="radio" name={name} checked={value.who === who} onChange={() => onChange({ who })} />
                {who === "anyone" ? "Anyone's" : "Only these identities'"}
              </label>
            ))}
          </div>
          {value.who === "restricted" && (
            <Chips label={`Allowed for ${label}`} values={value.allowed} mono onRemove={(v) => onChange({ allowed: value.allowed.filter((x) => x !== v) })}>
              <AddInput
                label={`Allow an identity for ${label}`}
                placeholder="GitHub login or Linear email, Enter"
                list="factory-identities"
                onAdd={(v) => !value.allowed.includes(lower(v)) && onChange({ allowed: [...value.allowed, lower(v)] })}
              />
            </Chips>
          )}
          {value.who === "restricted" && !value.allowed.length && <p className="text-tilde-critical">Nobody's issue or label can start it: add an identity.</p>}
        </div>

        <div className="space-y-1.5">
          <p className="font-medium">Trigger labels</p>
          <Chips label={`Trigger labels for ${label}`} values={value.triggerLabels} mono onRemove={(v) => onChange({ triggerLabels: value.triggerLabels.filter((x) => x !== v) })}>
            <AddInput
              label={`Add a trigger label for ${label}`}
              placeholder="factory:go, Enter"
              onAdd={(l) => !value.triggerLabels.includes(lower(l)) && onChange({ triggerLabels: [...value.triggerLabels, lower(l)] })}
            />
          </Chips>
          <p className="text-[11px] text-tilde-muted">
            Added in GitHub or Linear by {value.who === "anyone" ? "anyone" : "an allowed identity"}, on an issue waiting for {label}, including one someone else reported.
          </p>
        </div>
      </div>
    </fieldset>
  );
}
