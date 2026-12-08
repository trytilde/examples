/** @jsxImportSource react */
// The table's column panel, after AG Grid's tool panel: a thin rail on the right edge with
// vertical labels, and a panel sliding out from it (motion) to reorder columns by drag (or
// Alt+Up/Down on a focused row), show and hide them, and search them. The layout lasts the
// browser session (sessionStorage); it closes on Escape or a click outside.
import { AnimatePresence, motion, Reorder } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon, useDismiss } from "../shared/toolbar.tsx";
import { cx } from "../shared/ui.tsx";

const KEY = "factory.board.table.columns";

export type ColumnLayout = {
  order: string[];
  hidden: string[];
  /** Widths a person dragged; the rest use their column's default. */
  widths: Record<string, number>;
  setOrder(order: string[]): void;
  toggle(id: string): void;
  setWidth(id: string, width: number | undefined): void;
  reset(): void;
};

type Saved = { order: string[]; hidden: string[]; widths: Record<string, number> };

/** Column order, hidden columns and widths for the session; columns added since are appended. */
export function useColumns(ids: string[], defaultHidden: string[]): ColumnLayout {
  const [state, setState] = useState<Saved>(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Saved | null;
      if (saved) return { order: [...saved.order.filter((id) => ids.includes(id)), ...ids.filter((id) => !saved.order.includes(id))], hidden: saved.hidden, widths: saved.widths ?? {} };
    } catch {
      // Storage may be blocked in a sandboxed frame; the defaults hold.
    }
    return { order: ids, hidden: defaultHidden, widths: {} };
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      // As above.
    }
  }, [state]);
  return {
    ...state,
    setOrder: (order) => setState((s) => ({ ...s, order })),
    toggle: (id) => setState((s) => ({ ...s, hidden: s.hidden.includes(id) ? s.hidden.filter((h) => h !== id) : [...s.hidden, id] })),
    setWidth: (id, width) =>
      setState((s) => {
        const widths = { ...s.widths };
        if (width === undefined) delete widths[id];
        else widths[id] = width;
        return { ...s, widths };
      }),
    reset: () => setState({ order: ids, hidden: defaultHidden, widths: {} }),
  };
}

export function ColumnPanel({ columns, layout, initialOpen = false }: { columns: { id: string; header: string }[]; layout: ColumnLayout; initialOpen?: boolean }) {
  const [open, setOpen] = useState(initialOpen);
  const [query, setQuery] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, root);
  const header = (id: string) => columns.find((c) => c.id === id)!.header;
  const shown = layout.order.filter((id) => header(id).toLowerCase().includes(query.trim().toLowerCase()));
  const move = (id: string, by: number) => {
    const order = [...layout.order];
    const from = order.indexOf(id);
    const to = from + by;
    if (to < 0 || to >= order.length) return;
    order.splice(to, 0, ...order.splice(from, 1));
    layout.setOrder(order);
  };
  const row = (id: string) => (
    <>
      {!query && <Icon name="grip" className="cursor-grab text-tilde-muted active:cursor-grabbing" />}
      <label className="flex min-w-0 flex-1 items-center gap-2" onPointerDown={(e) => e.stopPropagation()}>
        <input type="checkbox" checked={!layout.hidden.includes(id)} onChange={() => layout.toggle(id)} />
        <span className="truncate">{header(id)}</span>
      </label>
    </>
  );
  const itemClass = "flex h-7 items-center gap-2 rounded px-1.5 outline-none select-none focus-visible:ring-2 focus-visible:ring-tilde-accent/50 hover:bg-tilde-canvas";

  return (
    <div ref={root} className="absolute inset-y-0 right-0 z-20 flex">
      <AnimatePresence>
        {open && (
          <motion.aside
            aria-label="Columns panel"
            initial={{ x: 24, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 24, opacity: 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 36 }}
            className="flex w-60 flex-col border-l border-tilde-line bg-tilde-surface text-[11px] shadow-xl"
          >
            <header className="flex h-9 shrink-0 items-center justify-between border-b border-tilde-line px-2">
              <h2 className="font-semibold">Columns</h2>
              <button type="button" aria-label="Close columns panel" className="flex size-6 items-center justify-center rounded text-tilde-muted hover:bg-tilde-canvas hover:text-tilde-ink" onClick={close}>
                <Icon name="x" />
              </button>
            </header>
            <div className="relative shrink-0 border-b border-tilde-line p-2">
              <Icon name="search" className="pointer-events-none absolute top-[15px] left-3.5 text-tilde-muted" />
              <input
                type="search"
                aria-label="Search columns"
                placeholder="Search columns"
                className="h-[26px] w-full rounded-md border border-tilde-line bg-tilde-surface pr-2 pl-6 outline-none focus:border-tilde-accent/60"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            {query ? (
              <ul aria-label="Columns" className="min-h-0 flex-1 overflow-y-auto p-1.5">
                {shown.map((id) => (
                  <li key={id} className={itemClass}>
                    {row(id)}
                  </li>
                ))}
                {!shown.length && <li className="px-1.5 py-3 text-tilde-muted">No column matches.</li>}
              </ul>
            ) : (
              <Reorder.Group axis="y" values={layout.order} onReorder={layout.setOrder} aria-label="Columns" className="min-h-0 flex-1 overflow-y-auto p-1.5">
                {layout.order.map((id) => (
                  <Reorder.Item
                    key={id}
                    value={id}
                    tabIndex={0}
                    aria-label={`${header(id)}, Alt+Up or Alt+Down to move`}
                    className={cx(itemClass, "bg-tilde-surface")}
                    whileDrag={{ scale: 1.02, boxShadow: "0 4px 12px rgb(0 0 0 / 0.15)" }}
                    onKeyDown={(e) => {
                      if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
                      e.preventDefault();
                      move(id, e.key === "ArrowUp" ? -1 : 1);
                    }}
                  >
                    {row(id)}
                  </Reorder.Item>
                ))}
              </Reorder.Group>
            )}
            <footer className="flex shrink-0 items-center justify-between border-t border-tilde-line px-2 py-1.5 text-tilde-muted">
              <span>Drag, or Alt+↑↓, to reorder</span>
              <button type="button" className="text-tilde-accent hover:underline" onClick={layout.reset}>
                Reset
              </button>
            </footer>
          </motion.aside>
        )}
      </AnimatePresence>
      <nav aria-label="Tool panels" className="flex w-7 shrink-0 flex-col items-center border-l border-tilde-line bg-tilde-surface pt-2">
        <button
          type="button"
          aria-expanded={open}
          aria-label="Columns"
          className={cx("flex flex-col items-center gap-1.5 rounded px-1 py-2 text-[10px] font-medium tracking-wide", open ? "bg-tilde-canvas text-tilde-ink" : "text-tilde-muted hover:bg-tilde-canvas hover:text-tilde-ink")}
          onClick={() => setOpen((o) => !o)}
        >
          <Icon name="columns" />
          <span className="[writing-mode:vertical-rl]">Columns</span>
        </button>
      </nav>
    </div>
  );
}
