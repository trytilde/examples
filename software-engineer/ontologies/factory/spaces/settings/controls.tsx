/** @jsxImportSource react */
// The Settings space's form controls: chips with an input that adds one, a labelled field, and the
// footer every section saves from.
import { type ReactNode, useState } from "react";
import { cx } from "../shared/ui.tsx";

export function Chips({ label, values, mono, onRemove, children }: { label: string; values: string[]; mono?: boolean; onRemove(v: string): void; children: ReactNode }) {
  return (
    <ul aria-label={label} className="flex flex-wrap items-center gap-1">
      {values.map((v) => (
        <li key={v} className={cx("inline-flex items-center gap-1 rounded-full bg-tilde-line/60 py-px pr-0.5 pl-2", mono && "font-mono text-[11px]")}>
          {v}
          <button type="button" aria-label={`Remove ${v}`} className="flex size-4 items-center justify-center rounded-full text-tilde-muted hover:bg-tilde-line hover:text-tilde-ink" onClick={() => onRemove(v)}>
            ×
          </button>
        </li>
      ))}
      <li>{children}</li>
    </ul>
  );
}

export function AddInput({ label, placeholder, list, onAdd }: { label: string; placeholder: string; list?: string; onAdd(value: string): void }) {
  const [text, setText] = useState("");
  const add = () => {
    if (text.trim()) onAdd(text.trim());
    setText("");
  };
  return (
    <input
      aria-label={label}
      className="tilde-input h-6 w-56 py-0 font-mono text-[11px]"
      placeholder={placeholder}
      list={list}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          add();
        }
      }}
      onBlur={add}
    />
  );
}

/** A list of values edited as chips, lower case when `lower`. */
export function ChipList({ label, values, placeholder, lower, onChange }: { label: string; values: string[]; placeholder: string; lower?: boolean; onChange(values: string[]): void }) {
  return (
    <Chips label={label} values={values} mono onRemove={(v) => onChange(values.filter((x) => x !== v))}>
      <AddInput
        label={`Add to ${label}`}
        placeholder={placeholder}
        onAdd={(v) => {
          const value = lower ? v.toLowerCase() : v;
          if (!values.includes(value)) onChange([...values, value]);
        }}
      />
    </Chips>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="block font-medium">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-tilde-muted">{hint}</span>}
    </label>
  );
}

/** What a section's save said, and whether it failed. */
export type Said = { message: string; failed: boolean };

/** A section's footer: what happened, Discard and Save. */
export function SaveBar({ said, dirty, blocked, onDiscard, saveLabel = "Save" }: { said: Said; dirty: boolean; blocked?: boolean; onDiscard(): void; saveLabel?: string }) {
  return (
    <footer className="flex shrink-0 flex-wrap items-center gap-2 border-t border-tilde-line px-4 py-2">
      <p role="status" className={cx("min-w-0 flex-1", said.failed ? "text-tilde-critical" : "text-tilde-muted")}>
        {said.message || (dirty ? "Unsaved changes" : "All changes saved")}
      </p>
      <button type="button" className="text-tilde-muted hover:text-tilde-ink disabled:opacity-40" disabled={!dirty} onClick={onDiscard}>
        Discard
      </button>
      <button type="submit" className="tilde-button h-7 py-0 text-xs" disabled={!dirty || blocked}>
        {saveLabel}
      </button>
    </footer>
  );
}

/**
 * A form's state over what was last saved: the draft, whether it differs, and a submit that runs
 * `save` and reports what it said.
 */
export function useForm<T>(initial: T, save: (form: T) => Promise<string>) {
  const [saved, setSaved] = useState(initial);
  const [form, setForm] = useState(initial);
  const [said, setSaid] = useState<Said>({ message: "", failed: false });
  return {
    form,
    said,
    dirty: JSON.stringify(form) !== JSON.stringify(saved),
    set(next: T, message = "") {
      setForm(next);
      setSaid({ message, failed: false });
    },
    discard() {
      setForm(saved);
      setSaid({ message: "", failed: false });
    },
    submit(e: { preventDefault(): void }) {
      e.preventDefault();
      setSaid({ message: "", failed: false });
      save(form).then(
        (message) => (setSaved(form), setSaid({ message, failed: false })),
        (error: Error) => setSaid({ message: error.message, failed: true }),
      );
    },
  };
}

/** A section's scrolling body above its footer. */
export function Body({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-tilde-canvas [scrollbar-width:thin]">
      <div className="mx-auto max-w-4xl space-y-4 p-4">{children}</div>
    </div>
  );
}
