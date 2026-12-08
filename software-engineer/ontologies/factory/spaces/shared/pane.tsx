/** @jsxImportSource react */
// A row's detail floating over its grid, and the pieces the three detail panes share.
import { ErrorNote } from "@trytilde/spaces";
import { motion } from "motion/react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { ThreadRow } from "./live.ts";
import { cx, Status, threadStatuses } from "./ui.tsx";

/**
 * The slide-out: full screen on a phone. With a `crumb` (e.g. the project and key) the header
 * carries the crumb and the title opens the body as its heading; without one the header carries
 * the title. Typography follows BoardUI's project board: 14/20 body, 13px muted labels.
 */
export function Pane({
  title,
  crumb,
  actions,
  status,
  onClose,
  loading,
  missing,
  error,
  children,
}: {
  title?: string;
  crumb?: ReactNode;
  /** Controls beside the close button, e.g. a link to the source. */
  actions?: ReactNode;
  status?: ReactNode;
  onClose(): void;
  loading: boolean;
  /** What does not exist, e.g. "This issue". */
  missing?: string;
  error?: { rawMessage?: string; message: string };
  children?: ReactNode;
}) {
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !(event.target as HTMLElement).closest("input, textarea, select")) onClose();
    };
    // Any press outside closes it, with no backdrop: a press on another row or card closes this
    // pane and that row's click then opens its own. A companion panel (`data-pane-companion`,
    // e.g. the issue's agent chat) counts as inside.
    const outside = (event: PointerEvent) => {
      const target = event.target as Element;
      if (panel.current && !panel.current.contains(target) && !target.closest?.("[data-pane-companion]")) onClose();
    };
    globalThis.addEventListener("keydown", close);
    globalThis.addEventListener("pointerdown", outside, true);
    return () => {
      globalThis.removeEventListener("keydown", close);
      globalThis.removeEventListener("pointerdown", outside, true);
    };
  }, [onClose]);
  const heading = title ?? (missing ? "Not found" : "Loading…");
  return (
    <motion.aside
      ref={panel}
      aria-label="Details"
      initial={{ opacity: 0, scale: 0.98, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      className="absolute top-3 right-3 bottom-3 z-30 flex w-[560px] max-w-[calc(100%-1.5rem)] origin-top-right flex-col overflow-hidden rounded-2xl border border-tilde-line bg-tilde-surface text-sm leading-5 text-tilde-ink shadow-[0_12px_40px_-8px_rgb(0_0_0/0.18),0_2px_6px_rgb(0_0_0/0.06)] max-sm:fixed max-sm:inset-2 max-sm:w-auto max-sm:max-w-none"
    >
      <header className="flex shrink-0 items-center gap-2 px-6 pt-5 pb-3 max-sm:px-4">
        {status}
        {crumb ? (
          <div className="flex min-w-0 flex-1 items-center gap-1 truncate text-[13px] leading-[18px] font-medium text-tilde-muted">{crumb}</div>
        ) : (
          <h2 className="min-w-0 flex-1 truncate text-[15px] leading-[22px] font-medium" title={title}>
            {heading}
          </h2>
        )}
        {actions}
        <CloseButton onClick={onClose} />
      </header>
      <div className="min-h-0 flex-1 space-y-7 overflow-auto px-6 pt-2 pb-8 [scrollbar-width:thin] max-sm:px-4">
        <ErrorNote error={error} />
        {crumb && (
          <h2 className="text-base leading-[22px] font-medium" title={title}>
            {heading}
          </h2>
        )}
        {missing ? (
          <p role="status" className="text-tilde-muted">
            {missing} doesn't exist.
          </p>
        ) : loading ? (
          <p role="status" className="animate-pulse text-tilde-muted">
            Loading…
          </p>
        ) : (
          children
        )}
      </div>
    </motion.aside>
  );
}

/** The round grey close button the floating panels share. */
export const CloseButton = ({ onClick, label = "Close" }: { onClick(): void; label?: string }) => (
  <button
    type="button"
    aria-label={label}
    title={`${label} (Esc)`}
    className="-mr-2 flex size-8 shrink-0 items-center justify-center rounded-full bg-tilde-line/80 text-tilde-muted transition-colors hover:bg-tilde-muted/25 hover:text-tilde-ink"
    onClick={onClick}
  >
    <svg aria-hidden="true" viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
      <path d="M4 4l8 8M12 4l-8 8" />
    </svg>
  </button>
);

export const Section = ({ label, children }: { label: string; children: ReactNode }) => (
  <section className="space-y-2.5">
    <h3 className="text-[13px] leading-[18px] font-medium text-tilde-muted">{label}</h3>
    {children}
  </section>
);

/** Label and value rows; a value that is absent shows as a dash. */
export const Facts = ({ rows }: { rows: [string, ReactNode][] }) => (
  <dl className="grid grid-cols-[7.5rem_1fr] items-baseline gap-x-4 gap-y-2.5 max-sm:grid-cols-[6.5rem_1fr]">
    {rows.map(([label, value]) => (
      <div key={label} className="contents">
        <dt className="font-medium text-tilde-muted">{label}</dt>
        <dd className="min-w-0 font-medium [overflow-wrap:anywhere]">{value || <span className="text-tilde-muted/60">—</span>}</dd>
      </div>
    ))}
  </dl>
);

export const Code = ({ children }: { children: ReactNode }) => <span className="font-mono text-[12px] select-all">{children}</span>;

/** A link out of the frame. The frame's sandbox may not allow new windows, so the address is
 * the link's text: it can always be selected and copied. */
export const External = ({ href }: { href: string }) => (
  <a href={href} target="_blank" rel="noreferrer" className="block truncate font-mono text-[12px] text-tilde-accent hover:underline" title={href}>
    {href}
  </a>
);

/**
 * Threads as rows. Where the thread's detail is in this space (`onOpen`) a row opens it;
 * elsewhere it carries the thread's id, which the Threads space finds it by.
 */
export function ThreadList({ threads, onOpen, note, empty }: { threads: ThreadRow[]; onOpen?(id: string): void; note?(thread: ThreadRow): string; empty?: string }) {
  if (!threads.length) return empty ? <p className="text-tilde-muted">{empty}</p> : null;
  return (
    <ul className="space-y-0.5">
      {threads.map((t) => {
        const row = (
          <>
            <Status options={threadStatuses} id={t.status} />
            <span className="min-w-0 flex-1 truncate text-left" title={t.title}>
              {t.title}
            </span>
            <span className="shrink-0 text-tilde-muted">{note ? note(t) : t.agent}</span>
          </>
        );
        const layout = "flex h-7 w-full items-center gap-2 rounded px-1.5";
        return (
          <li key={t.id}>
            {onOpen ? (
              <button type="button" className={cx(layout, "hover:bg-tilde-canvas")} onClick={() => onOpen(t.id)}>
                {row}
              </button>
            ) : (
              <>
                <div className={layout}>{row}</div>
                <p className="truncate pb-1 pl-1.5 text-tilde-muted">
                  Thread <Code>{t.id}</Code> · agent <Code>{t.agentId}</Code>
                </p>
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}

const checkDots: Record<string, string> = { passing: "bg-tilde-good", failing: "bg-tilde-critical", pending: "bg-tilde-series-4" };

export function CheckList({ checks }: { checks: { name: string; status: string; url?: string }[] }) {
  if (!checks.length) return <p className="text-tilde-muted">No checks reported.</p>;
  return (
    <ul>
      {checks.map((check) => (
        <li key={check.name} className="flex items-center gap-2 py-0.5">
          <span className={cx("size-2 shrink-0 rounded-full", checkDots[check.status] ?? "bg-tilde-muted/40")} />
          {check.url ? (
            <a href={check.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate font-mono text-[11px] hover:underline" title={check.url}>
              {check.name}
            </a>
          ) : (
            <span className="min-w-0 flex-1 truncate font-mono text-[11px]">{check.name}</span>
          )}
          <span className="text-tilde-muted">{check.status}</span>
        </li>
      ))}
    </ul>
  );
}

export type FindingRow = { id: string; severity: string; path: string; line: bigint; text: string; resolved: boolean };

/** One reviewer finding; `action` is a control beside it (resolving, on the pull request). */
export function FindingCard({ finding, action }: { finding: FindingRow; action?: ReactNode }) {
  return (
    <div className={cx("space-y-0.5 rounded-tilde border border-tilde-line p-2", finding.resolved && "opacity-60")}>
      <div className="flex items-center gap-2">
        <span className={cx("rounded px-1 text-[10px] font-medium", finding.severity === "blocking" ? "bg-tilde-critical/15 text-tilde-critical" : "bg-tilde-line/70 text-tilde-muted")}>
          {finding.severity}
        </span>
        <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-tilde-muted" title={`${finding.path}:${finding.line}`}>
          {finding.path}:{String(finding.line)}
        </span>
        {finding.resolved ? <span className="text-tilde-muted">resolved</span> : action}
      </div>
      <p className="whitespace-pre-wrap">{finding.text}</p>
    </div>
  );
}

/**
 * What an action came to, in words: done, waiting for a lead's approval, or why not. Its effect
 * arrives through the realtime view showing the thing, so nothing is refetched.
 */
export function useOutcome() {
  const [message, setMessage] = useState("");
  const run = async (invocation: Promise<{ status: string; error: string }>) => {
    setMessage("");
    try {
      const r = await invocation;
      setMessage(r.status === "pending_approval" ? "Waiting for a lead's approval." : r.status === "succeeded" ? "Saved." : r.error || r.status);
    } catch (e) {
      setMessage((e as { rawMessage?: string }).rawMessage || (e instanceof Error ? e.message : "The action failed."));
    }
  };
  return { message, run };
}
