/** @jsxImportSource react */
// A filter bar's controls, after Tilde's web console toolbars (`ToolbarSelect`,
// `FilterSearchInput` and the segmented `Tabs` in its logs and tracing pages): 26px high, 11px
// text, rounded borders, a select showing a muted prefix and its value, a menu of separated
// rows with the picked one bold. Built here on the preset's tokens: a space has no shadcn.
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { cx } from "./ui.tsx";

/** The few line icons the toolbars use (lucide's paths, 24px grid). */
const paths = {
  search: "M21 21l-4.3-4.3M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14z",
  chevron: "M6 9l6 6 6-6",
  check: "M20 6 9 17l-5-5",
  x: "M18 6 6 18M6 6l12 12",
  columns: "M3 3h18v18H3zM9 3v18M15 3v18",
  grip: "M9 5h.01M9 12h.01M9 19h.01M15 5h.01M15 12h.01M15 19h.01",
  sort: "M12 5v14M5 12l7 7 7-7",
} as const;

export function Icon({ name, className }: { name: keyof typeof paths; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === "grip" ? 3 : 2} strokeLinecap="round" strokeLinejoin="round" className={cx("size-3 shrink-0", className)}>
      <path d={paths[name]} />
    </svg>
  );
}

const control = "h-[26px] rounded-md border border-tilde-line bg-tilde-surface text-[11px]";

/** Closes on a click outside `ref` or on Escape. */
export function useDismiss(open: boolean, close: () => void, ref: { current: HTMLElement | null }) {
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && close();
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("pointerdown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("keydown", key);
    };
  }, [open, close, ref]);
}

/** A compact filter dropdown sized to its value. `""` is the "any" option. */
export function ToolbarSelect({ label, prefix, value, options, onChange }: { label: string; prefix?: string; value: string; options: { value: string; label: string; hint?: string }[]; onChange(value: string): void }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const list = useId();
  useDismiss(open, () => setOpen(false), root);
  const current = options.find((o) => o.value === value) ?? options[0];
  const pick = (v: string) => {
    onChange(v);
    setOpen(false);
  };
  return (
    <div ref={root} className="relative shrink-0">
      <button
        type="button"
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={list}
        aria-haspopup="listbox"
        className={cx(control, "inline-flex items-center gap-1.5 px-2 hover:bg-tilde-canvas", open && "bg-tilde-canvas", value && "border-tilde-accent/50")}
        onClick={() => {
          setActive(Math.max(0, options.indexOf(current)));
          setOpen((o) => !o);
        }}
        onKeyDown={(e) => {
          if (!open && (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            setActive(Math.max(0, options.indexOf(current)));
            setOpen(true);
          } else if (open && e.key === "ArrowDown") (e.preventDefault(), setActive((a) => Math.min(options.length - 1, a + 1)));
          else if (open && e.key === "ArrowUp") (e.preventDefault(), setActive((a) => Math.max(0, a - 1)));
          else if (open && e.key === "Enter") (e.preventDefault(), pick(options[active].value));
        }}
      >
        {prefix && <span className="text-tilde-muted">{prefix}</span>}
        <span className={cx(value && "font-medium")}>{current.label}</span>
        <Icon name="chevron" className="text-tilde-muted" />
      </button>
      {open && (
        <ul id={list} role="listbox" aria-label={label} className="absolute top-full right-0 z-50 mt-1 max-h-72 w-max min-w-40 overflow-y-auto rounded-md border border-tilde-line bg-tilde-surface text-[11px] shadow-lg">
          {options.map((o, i) => (
            <li
              key={o.value}
              role="option"
              aria-selected={o.value === value}
              className={cx("flex min-h-7 cursor-default items-center gap-2 border-b border-tilde-line/50 px-2 last:border-b-0", i === active && "bg-tilde-canvas", o.value === value && "font-semibold")}
              onPointerEnter={() => setActive(i)}
              onClick={() => pick(o.value)}
            >
              <span className="grid flex-1 py-1">
                {o.label}
                {o.hint && <span className="font-normal text-tilde-muted">{o.hint}</span>}
              </span>
              {o.value === value && <Icon name="check" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export type MultiOption = { value: string; label: string; icon: ReactNode; group?: string };

/** Up to three round icons overlapping, then +N: what a multi-select holds. */
export function IconStack({ icons }: { icons: ReactNode[] }) {
  return (
    <span className="flex items-center">
      {icons.slice(0, 3).map((icon, i) => (
        <span key={i} className="-ms-1 flex size-[18px] items-center justify-center overflow-hidden rounded-full bg-tilde-surface shadow-[0_0_0_1.5px_var(--color-tilde-surface)] ring-1 ring-tilde-line first:ms-0">
          {icon}
        </span>
      ))}
      {icons.length > 3 && <span className="ms-1 text-tilde-muted tabular-nums">+{icons.length - 3}</span>}
    </span>
  );
}

/**
 * A multi-select filter in the same compact shape as `ToolbarSelect`: icons before each option,
 * options grouped when they carry a `group`, and the picked ones as an overlapping icon stack in
 * the trigger (their label too when only one is picked). The menu opens on a search box that
 * narrows the options as you type; arrows move, Enter toggles, Esc closes. (No cmdk in a space;
 * this is its pattern, small.)
 */
export function ToolbarMulti({ label, prefix, values, options, onChange }: { label: string; prefix: string; values: string[]; options: MultiOption[]; onChange(values: string[]): void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const list = useId();
  const close = () => {
    setOpen(false);
    setQuery("");
  };
  useDismiss(open, close, root);
  const picked = options.filter((o) => values.includes(o.value));
  const toggle = (v: string) => onChange(values.includes(v) ? values.filter((x) => x !== v) : [...values, v]);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = options.filter((o) => words.every((w) => o.label.toLowerCase().includes(w)));
  const groups = [...new Set(shown.map((o) => o.group ?? ""))];
  // Arrow order follows the groups as drawn.
  const ordered = groups.flatMap((g) => shown.filter((o) => (o.group ?? "") === g));
  const current = ordered[Math.min(active, ordered.length - 1)];
  return (
    <div
      ref={root}
      className="relative shrink-0"
      onKeyDown={(e) => {
        if (!open) return;
        // Typing anywhere in the menu goes to the search box.
        if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && document.activeElement !== search.current) search.current?.focus();
      }}
    >
      <button
        type="button"
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={list}
        aria-haspopup="listbox"
        className={cx(control, "inline-flex items-center gap-1.5 px-2 hover:bg-tilde-canvas", open && "bg-tilde-canvas", picked.length > 0 && "border-tilde-accent/50")}
        onClick={() => (open ? close() : (setOpen(true), setActive(0)))}
        onKeyDown={(e) => {
          if (!open && (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ")) (e.preventDefault(), setOpen(true), setActive(0));
        }}
      >
        <span className="text-tilde-muted">{prefix}</span>
        {picked.length === 0 ? <span>All</span> : <IconStack icons={picked.map((o) => o.icon)} />}
        {picked.length === 1 && <span className="max-w-24 truncate font-medium">{picked[0].label}</span>}
        <Icon name="chevron" className="text-tilde-muted" />
      </button>
      {open && (
        <div className="absolute top-full left-0 z-50 mt-1 flex max-h-80 w-max min-w-52 flex-col overflow-hidden rounded-md border border-tilde-line bg-tilde-surface text-[11px] shadow-lg">
          <div className="relative shrink-0 border-b border-tilde-line">
            <Icon name="search" className="pointer-events-none absolute top-[9px] left-2 text-tilde-muted" />
            <input
              ref={search}
              // deno-lint-ignore jsx-no-autofocus
              autoFocus
              type="search"
              role="searchbox"
              aria-label={`Search ${label.toLowerCase()}`}
              aria-controls={list}
              aria-activedescendant={current ? `${list}-${current.value}` : undefined}
              placeholder={`Search ${label.toLowerCase()}…`}
              className="h-[30px] w-full bg-transparent pr-2 pl-7 outline-none placeholder:text-tilde-muted [&::-webkit-search-cancel-button]:hidden"
              value={query}
              onChange={(e) => (setQuery(e.target.value), setActive(0))}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") (e.preventDefault(), setActive((a) => Math.min(ordered.length - 1, a + 1)));
                else if (e.key === "ArrowUp") (e.preventDefault(), setActive((a) => Math.max(0, a - 1)));
                else if (e.key === "Enter") (e.preventDefault(), current && toggle(current.value));
              }}
            />
          </div>
          <div id={list} role="listbox" aria-label={label} aria-multiselectable="true" className="min-h-0 flex-1 overflow-y-auto">
            {groups.map((g) => (
              <div key={g} role="group" aria-label={g || undefined}>
                {g && <div className="border-b border-tilde-line/50 bg-tilde-canvas px-2 py-1 text-[10px] font-semibold tracking-wide text-tilde-muted uppercase">{g}</div>}
                {shown
                  .filter((o) => (o.group ?? "") === g)
                  .map((o) => {
                    const on = values.includes(o.value);
                    return (
                      <div
                        key={o.value}
                        id={`${list}-${o.value}`}
                        role="option"
                        aria-selected={on}
                        className={cx("flex min-h-7 cursor-default items-center gap-2 border-b border-tilde-line/50 px-2 last:border-b-0", o === current && "bg-tilde-canvas", on && "font-semibold")}
                        onPointerEnter={() => setActive(ordered.indexOf(o))}
                        onClick={() => (toggle(o.value), search.current?.focus())}
                      >
                        <span aria-hidden="true" className={cx("flex size-3 items-center justify-center rounded-[3px] border", on ? "border-tilde-accent bg-tilde-accent text-white" : "border-tilde-line")}>
                          {on && <Icon name="check" className="size-2.5" />}
                        </span>
                        {o.icon}
                        <span className="flex-1 py-1">{o.label}</span>
                      </div>
                    );
                  })}
              </div>
            ))}
            {!shown.length && <p className="px-2 py-3 text-tilde-muted">No match.</p>}
          </div>
          {values.length > 0 && (
            <button type="button" className="shrink-0 border-t border-tilde-line bg-tilde-surface px-2 py-1.5 text-left text-tilde-accent hover:underline" onClick={() => onChange([])}>
              Clear {label.toLowerCase()}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** The search field: a leading icon, a clear button. */
export function ToolbarSearch({ label, placeholder, value, onChange }: { label: string; placeholder: string; value: string; onChange(value: string): void }) {
  return (
    <div className="relative h-[26px] min-w-40 flex-1 sm:max-w-72">
      <Icon name="search" className="pointer-events-none absolute top-[7px] left-1.5 text-tilde-muted" />
      <input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        className={cx(control, "w-full pr-6 pl-6 outline-none placeholder:text-tilde-muted focus:border-tilde-accent/60 [&::-webkit-search-cancel-button]:hidden")}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {value && (
        <button type="button" aria-label="Clear search" className="absolute top-[3px] right-[3px] flex size-5 items-center justify-center rounded text-tilde-muted hover:bg-tilde-canvas hover:text-tilde-ink" onClick={() => onChange("")}>
          <Icon name="x" className="size-2.5" />
        </button>
      )}
    </div>
  );
}

/** Segmented choices, like the console's severity tabs. */
export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: ReactNode }[]; onChange(value: T): void }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex h-[26px] shrink-0 items-center gap-0.5 rounded-md bg-tilde-line/60 p-0.5 text-[11px]">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          className={cx("h-[22px] rounded px-2", o.value === value ? "bg-tilde-surface font-bold shadow-sm" : "text-tilde-muted hover:text-tilde-ink")}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A toolbar toggle button, e.g. "Needs you". */
export function ToolbarToggle({ pressed, onClick, children }: { pressed: boolean; onClick(): void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={pressed} className={cx(control, "inline-flex shrink-0 items-center gap-1.5 px-2 whitespace-nowrap", pressed ? "border-tilde-series-4/70 bg-tilde-series-4/15 font-medium" : "text-tilde-muted hover:bg-tilde-canvas hover:text-tilde-ink")} onClick={onClick}>
      {children}
    </button>
  );
}
