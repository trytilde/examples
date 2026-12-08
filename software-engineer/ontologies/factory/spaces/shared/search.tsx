/** @jsxImportSource react */
// The grids' search box: the query as typed, with suggestions for the term at the caret (field
// names, then a field's values) and the parser's message when a term is invalid. Enter applies.
// The old app's chip editor (base-ui Autocomplete, react-hook-form) is not ported: one input
// over the same language, no extra dependencies.
import { useEffect, useRef, useState } from "react";
import { type Field, parseQuery, suggestions } from "./query.ts";
import { cx } from "./ui.tsx";

export function SearchInput({
  label,
  value,
  fields,
  rows,
  onApply,
}: {
  label: string;
  /** The applied query. */
  value: string;
  fields: Field[];
  /** Loaded rows: text fields suggest their values. */
  rows: readonly object[];
  onApply(query: string): void;
}) {
  const [draft, setDraft] = useState(value);
  const [caret, setCaret] = useState(value.length);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const moveCaret = useRef<number | null>(null);
  useEffect(() => {
    setDraft(value);
    setError("");
  }, [value]);
  // A picked suggestion puts the caret after the term it completed.
  useEffect(() => {
    if (moveCaret.current === null) return;
    input.current?.setSelectionRange(moveCaret.current, moveCaret.current);
    moveCaret.current = null;
  }, [draft]);

  const items = open ? suggestions(draft, Math.min(caret, draft.length), fields, rows) : [];
  const apply = (query: string) => {
    try {
      parseQuery(query, fields);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Invalid search");
      setOpen(true);
      return;
    }
    setError("");
    setOpen(false);
    onApply(query.trim());
  };
  const pick = (item: { value: string; caret: number }) => {
    setDraft(item.value);
    setCaret(item.caret);
    setActive(-1);
    setError("");
    moveCaret.current = item.caret;
    input.current?.focus();
  };

  return (
    <form
      role="search"
      aria-label={label}
      className="relative min-w-40 flex-1"
      onSubmit={(e) => {
        e.preventDefault();
        if (active >= 0 && items[active]) pick(items[active]);
        else apply(draft);
      }}
    >
      <input
        ref={input}
        aria-label={label}
        aria-invalid={!!error}
        className="tilde-input h-[26px] w-full pr-7 font-mono text-[11px]"
        placeholder="Words (each a prefix) or field:value…"
        maxLength={8192}
        spellCheck={false}
        autoComplete="off"
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          setCaret(e.target.selectionStart ?? e.target.value.length);
          setActive(-1);
          setError("");
          setOpen(true);
        }}
        onSelect={(e) => setCaret(e.currentTarget.selectionStart ?? draft.length)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (!items.length) return setOpen(true);
            const down = e.key === "ArrowDown";
            setActive((i) => (down ? (i + 1) % items.length : i <= 0 ? items.length - 1 : i - 1));
          } else if (e.key === "Tab" && open && items.length) {
            e.preventDefault();
            pick(items[Math.max(active, 0)]);
          } else if (e.key === "Escape" && open) {
            e.stopPropagation();
            setOpen(false);
          }
        }}
      />
      {draft && (
        <button
          type="button"
          aria-label="Clear search"
          title="Clear search"
          className="absolute top-0 right-0 flex size-[26px] items-center justify-center text-tilde-muted hover:text-tilde-ink"
          onClick={() => {
            setDraft("");
            apply("");
            input.current?.focus();
          }}
        >
          ×
        </button>
      )}
      {open && (
        // Mouse presses keep the input's focus, so a click picks before blur closes the popup.
        <div
          className="absolute top-[30px] left-0 z-40 w-full max-w-xl min-w-80 overflow-hidden rounded-tilde border border-tilde-line bg-tilde-surface shadow-lg"
          onMouseDown={(e) => e.preventDefault()}
        >
          {error && (
            <p role="alert" className="border-b border-tilde-line px-3 py-2 text-tilde-critical">
              {error}
            </p>
          )}
          {items.length > 0 ? (
            <ul role="listbox" aria-label="Search suggestions" className="max-h-64 overflow-y-auto p-1">
              {items.map((item, i) => (
                <li
                  key={item.value}
                  role="option"
                  aria-selected={i === active}
                  className={cx("flex cursor-default items-center justify-between gap-3 rounded px-2 py-1 text-[11px]", i === active && "bg-tilde-canvas")}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(item)}
                >
                  <code className={cx("truncate", item.label.endsWith(":") && "font-bold")}>{item.label}</code>
                  <span className="shrink-0 text-[10px] text-tilde-muted">{item.description}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-3 py-2 text-tilde-muted">{draft.includes(":") ? "Enter a value, then press Enter." : "Enter text, then press Enter."}</p>
          )}
          <p className="border-t border-tilde-line bg-tilde-canvas px-3 py-1.5 text-[10px] text-tilde-muted">
            ↑↓ suggestions · Tab completes · Enter applies · <code>field:value</code>, <code>-field:value</code>, <code>a|b</code>, <code>*text*</code>, <code>n:&gt;10</code> · quote values with spaces
          </p>
        </div>
      )}
    </form>
  );
}
