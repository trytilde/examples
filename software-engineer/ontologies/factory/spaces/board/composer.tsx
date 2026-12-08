/** @jsxImportSource react */
// The board's composer, after BoardUI's create-ticket sheet: a 560px card with 24px corners rising
// from the bottom centre (its "genie": scaling up from the bottom edge over ~0.48s, no backdrop),
// a borderless 16px title, a 14px description, property pickers with icons, then Cancel and the
// primary action. Esc closes; Cmd/Ctrl+Enter submits; Enter in the title moves to the description.
// "+ Issue" opens it as a form (the issue starts in Intake). "Ask Ash" starts as one message box;
// sending grows the card into a chat panel (motion layout, ~0.3s) on Ash's thread, whose first
// message can become an issue in Intake.
import type { Editor } from "@tiptap/react";
import { motion } from "motion/react";
import { type ComponentType, type ReactNode, useEffect, useRef, useState } from "react";
import type { ChatLine, IssueType } from "../shared/factory.tsx";
import { SourceMark, types } from "../shared/factory.tsx";
import { Icon } from "../shared/toolbar.tsx";
import { cx } from "../shared/ui.tsx";
import { MarkdownEditor } from "./editor.tsx";

export type Attachment = { url: string; label?: string };
export type Draft = { title: string; description: string; attachments?: Attachment[]; type: IssueType; severity?: string; fromAsh?: ChatLine[] };

/**
 * Chatting with Ash from the board: `start` sends the first message and answers the thread it
 * opened, `Chat` shows that thread. The host gives it where a space can start a conversation
 * with an agent; without it the board offers only "+ Issue".
 */
export type AshChat = { start(message: string): Promise<string>; Chat: ComponentType<{ thread: string; className?: string }> };

const genie = {
  initial: { opacity: 0, y: 140, scaleX: 0.35, scaleY: 0.15 },
  animate: { opacity: 1, y: 0, scaleX: 1, scaleY: 1, transition: { duration: 0.48, ease: [0.32, 0.72, 0, 1] } },
  exit: { opacity: 0, y: 120, scaleX: 0.4, scaleY: 0.2, transition: { duration: 0.3, ease: [0.4, 0, 1, 1] } },
} as const;

const shadow = "shadow-[0_1px_1px_rgb(0_0_0/0.04),0_4px_4px_rgb(0_0_0/0.02),0_0_120px_rgb(0_0_0/0.1),0_0_48px_rgb(0_0_0/0.2)]";
const primary = "inline-flex h-9 items-center justify-center rounded-[10px] bg-tilde-accent px-3 text-sm font-medium text-white shadow-[0_1px_2px_rgb(0_0_0/0.05)] hover:brightness-110 disabled:opacity-50";
const secondary =
  "inline-flex h-9 items-center justify-center rounded-[10px] bg-[light-dark(#ffffff,#262626)] px-3 text-sm font-medium text-tilde-ink shadow-[0_1px_2px_rgb(0_0_0/0.05),inset_0_0_0_1px_light-dark(#ebebeb,#404040)] hover:bg-tilde-canvas";

/** A textarea that grows with its text (the template's grid trick: an invisible copy sets the height). */
function Grow({ value, onChange, className, ...rest }: { value: string; onChange(v: string): void; className: string; placeholder: string; "aria-label": string; autoFocus?: boolean; onKeyDown?(e: React.KeyboardEvent<HTMLTextAreaElement>): void; inputRef?: React.Ref<HTMLTextAreaElement> }) {
  const { inputRef, ...props } = rest;
  return (
    <div className={cx("relative grid", className)}>
      <span aria-hidden="true" className="invisible whitespace-pre-wrap [overflow-wrap:anywhere]">
        {value || props.placeholder}
        {"​"}
      </span>
      <textarea
        ref={inputRef}
        rows={1}
        className="absolute inset-0 size-full resize-none overflow-hidden border-0 bg-transparent p-0 outline-none placeholder:text-tilde-muted"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        {...props}
      />
    </div>
  );
}

/** A property picker: an icon and the value as text over an invisible native select. */
function Picker({ label, icon, value, empty, options, onChange }: { label: string; icon: ReactNode; value: string; empty?: string; options: { value: string; label: string }[]; onChange(v: string): void }) {
  const current = options.find((o) => o.value === value);
  return (
    <label className={cx("relative inline-flex h-7 items-center gap-1.5 rounded-md px-1 text-sm font-medium hover:bg-tilde-canvas", current ? "text-tilde-ink" : "text-tilde-muted")}>
      {icon}
      {current?.label ?? empty}
      <select aria-label={label} className="absolute inset-0 cursor-pointer opacity-0" value={value} onChange={(e) => onChange(e.target.value)}>
        {empty && <option value="">{empty}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

const glyph = (d: string) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="size-[18px] shrink-0 text-tilde-muted">
    <path d={d} />
  </svg>
);
const typeIcon = glyph("M4 7h16M4 12h10M4 17h6");
const severityIcon = glyph("M12 3a9 9 0 1 0 9 9M12 12l6-6");

export function Composer({ mode, ash, ashThread, onClose, onCreate }: { mode: "issue" | "ash"; ash?: AshChat; ashThread?: string; onClose(): void; onCreate(draft: Draft): void }) {
  // Ask Ash grows into the chat panel once the first message is sent (or opens grown on a thread).
  const [thread, setThread] = useState(ashThread);
  const [asked, setAsked] = useState("");
  const expanded = mode === "ash" && !!thread;
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    globalThis.addEventListener("keydown", key);
    return () => globalThis.removeEventListener("keydown", key);
  }, [onClose]);
  return (
    <div className={cx("pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-3 max-sm:bottom-3", expanded && "max-sm:inset-0 max-sm:px-0")}>
      <motion.section
        role="dialog"
        aria-label={mode === "issue" ? "New issue" : "Ask Ash"}
        layout
        {...genie}
        transition={{ layout: { duration: 0.3, ease: [0.32, 0.72, 0, 1] } }}
        style={{ transformOrigin: "center bottom", borderRadius: 24 }}
        className={cx(
          "pointer-events-auto max-w-full bg-[light-dark(#ffffff,#1c1c1c)] text-tilde-ink",
          shadow,
          expanded ? "flex h-[66vh] w-[880px] flex-col overflow-hidden max-sm:h-full max-sm:w-full max-sm:rounded-none!" : "max-h-[calc(100dvh-56px)] w-[560px] overflow-y-auto p-4",
        )}
      >
        <motion.header layout="position" className={cx("flex shrink-0 items-start justify-between gap-3", expanded ? "border-b border-tilde-line px-4 py-3" : "mb-2.5")}>
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-0.5 pt-0.5 text-[13px] leading-[18px] font-medium text-tilde-muted">
            <span>Board</span>
            <span aria-hidden="true" className="px-0.5 opacity-60">
              ›
            </span>
            {mode === "issue" ? (
              <span className="whitespace-nowrap">New issue</span>
            ) : (
              <span className="flex items-center gap-1">
                <SourceMark issue={{ source: "chat" }} />
                Ask Ash
              </span>
            )}
          </nav>
          <span className="flex shrink-0 items-center gap-2">
            {expanded && <FileFromChat asked={asked} onCreate={onCreate} />}
            <button type="button" aria-label="Close" title="Close (Esc)" className="flex size-6 shrink-0 items-center justify-center rounded-full bg-tilde-line text-tilde-muted hover:text-tilde-ink" onClick={onClose}>
              <Icon name="x" />
            </button>
          </span>
        </motion.header>
        {mode === "issue" ? (
          <IssueForm onClose={onClose} onCreate={onCreate} />
        ) : expanded ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.15, duration: 0.2 } }} className="min-h-0 flex-1">
            {ash && <ash.Chat thread={thread!} className="h-full" />}
          </motion.div>
        ) : (
          ash && <AshStart ash={ash} onSent={(id, text) => (setAsked(text), setThread(id))} />
        )}
      </motion.section>
    </div>
  );
}

function IssueForm({ onClose, onCreate }: { onClose(): void; onCreate(draft: Draft): void }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [type, setType] = useState<IssueType>("task");
  const [severity, setSeverity] = useState("");
  const [keep, setKeep] = useState(false);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const descriptionRef = useRef<Editor | null>(null);
  const valid = title.trim().length >= 3;
  const submit = () => {
    if (!valid) return;
    // Every new issue starts in Intake.
    onCreate({ title: title.trim(), description: description.trim(), attachments, type, severity: severity || undefined });
    if (keep) {
      setTitle("");
      setDescription("");
      setAttachments([]);
      descriptionRef.current?.commands.clearContent();
      titleRef.current?.focus();
    } else onClose();
  };
  const cmdEnter = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) (e.preventDefault(), submit());
  };
  return (
    <form
      aria-label="New issue"
      className="flex flex-col gap-8"
      onKeyDown={cmdEnter}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Grow
          aria-label="Title"
          placeholder="Issue title"
          autoFocus
          inputRef={titleRef}
          className="min-h-[22px] text-base leading-[22px] font-medium"
          value={title}
          onChange={setTitle}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.metaKey && !e.ctrlKey) (e.preventDefault(), descriptionRef.current?.commands.focus());
          }}
        />
        <MarkdownEditor placeholder="Description (optional): markdown, ⌘K for a link" onChange={setDescription} editorRef={descriptionRef} />
        <Attachments value={attachments} onChange={setAttachments} />
      </div>
      <div className="flex flex-col gap-3">
        <div className="-mx-1 flex flex-wrap items-center gap-x-3 gap-y-2">
          <Picker label="Type" icon={typeIcon} value={type} options={types.map((t) => ({ value: t.id, label: t.label }))} onChange={(v) => setType(v as IssueType)} />
          <Picker label="Severity" icon={severityIcon} value={severity} empty="Severity" options={["P0", "P1", "P2", "P3"].map((p) => ({ value: p, label: p }))} onChange={setSeverity} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 select-none">
            <input type="checkbox" role="switch" className="peer sr-only" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
            <span aria-hidden="true" className={cx("flex h-4 w-7 items-center rounded-full p-0.5 transition-colors duration-200", keep ? "justify-end bg-tilde-accent" : "justify-start bg-tilde-line")}>
              <span className="size-3 rounded-full bg-white shadow-[0_3px_3px_rgb(0_0_0/0.03),0_0.75px_0_rgb(0_0_0/0.05)]" />
            </span>
            <span className="text-[13px] leading-[18px] font-medium text-tilde-muted">Keep creating</span>
          </label>
          <div className="ms-auto flex gap-2.5">
            <button type="button" className={secondary} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className={primary} disabled={!valid} title="Create issue (⌘↵)">
              Create issue
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}

const linkIcon = (
  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="size-3 shrink-0 text-tilde-muted">
    <path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" />
  </svg>
);

const domain = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

/** Links attached to the issue (no uploads yet): a URL and an optional label each, as removable chips. */
function Attachments({ value, onChange }: { value: Attachment[]; onChange(value: Attachment[]): void }) {
  const [adding, setAdding] = useState(false);
  const [url, setUrl] = useState("");
  const [label, setLabel] = useState("");
  const href = /^https?:\/\//i.test(url.trim()) ? url.trim() : url.trim() && `https://${url.trim()}`;
  const add = () => {
    if (!href) return;
    onChange([...value, { url: href, label: label.trim() || undefined }]);
    setUrl("");
    setLabel("");
    setAdding(false);
  };
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") (e.preventDefault(), e.stopPropagation(), add());
    if (e.key === "Escape") (e.preventDefault(), e.stopPropagation(), setAdding(false));
  };
  return (
    <section aria-label="Attachments" className="flex flex-col gap-1.5 pt-1">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[13px] leading-[18px] font-medium text-tilde-muted">Attachments</span>
        {value.map((a, i) => (
          <span key={`${a.url}-${i}`} className="inline-flex h-6 max-w-56 items-center gap-1 rounded-md bg-[light-dark(#ffffff,#262626)] ps-1.5 pe-0.5 text-[12px] font-medium shadow-[inset_0_0_0_1px_light-dark(#ebebeb,#404040)]" title={a.url}>
            {linkIcon}
            <span className="truncate">{a.label ?? domain(a.url)}</span>
            <button type="button" aria-label={`Remove ${a.label ?? domain(a.url)}`} className="flex size-4 shrink-0 items-center justify-center rounded text-tilde-muted hover:bg-tilde-canvas hover:text-tilde-ink" onClick={() => onChange(value.filter((_, j) => j !== i))}>
              <Icon name="x" className="size-2.5" />
            </button>
          </span>
        ))}
        {!adding && (
          <button type="button" className="h-6 rounded-md px-1.5 text-[13px] font-medium text-tilde-accent hover:bg-tilde-canvas" onClick={() => setAdding(true)}>
            + Add link
          </button>
        )}
      </div>
      {adding && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-tilde-canvas p-1">
          {/* deno-lint-ignore jsx-no-autofocus */}
          <input autoFocus type="url" aria-label="Attachment URL" placeholder="https://…" className="h-6 min-w-40 flex-1 bg-transparent px-1.5 text-[13px] outline-none placeholder:text-tilde-muted" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={keys} />
          <input aria-label="Attachment label" placeholder="Label (optional)" className="h-6 w-36 bg-transparent px-1.5 text-[13px] outline-none placeholder:text-tilde-muted" value={label} onChange={(e) => setLabel(e.target.value)} onKeyDown={keys} />
          <button type="button" className="h-6 rounded-md px-2 text-[12px] font-medium text-tilde-accent hover:bg-tilde-surface disabled:opacity-40" disabled={!href} onClick={add}>
            Add
          </button>
        </div>
      )}
    </section>
  );
}

/** Ask Ash's first message: sent through the host's seam, then the panel grows and the chat opens on that thread, the message already its first. */
function AshStart({ ash, onSent }: { ash: AshChat; onSent(threadId: string, text: string): void }) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const send = async () => {
    const message = text.trim();
    if (message.length < 3 || sending) return;
    setSending(true);
    setError("");
    try {
      onSent(await ash.start(message), message);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ash could not take the message");
      setSending(false);
    }
  };
  return (
    <form
      aria-label="Ask Ash"
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <Grow
        aria-label="Message to Ash"
        placeholder="Describe a bug or ask for a change"
        autoFocus
        className="min-h-[22px] text-base leading-[22px] font-medium"
        value={text}
        onChange={setText}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) (e.preventDefault(), void send());
        }}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className={cx("text-[13px] leading-[18px] font-medium", error ? "text-tilde-critical" : "text-tilde-muted")}>{error || "Enter to send · Shift+Enter for a new line"}</span>
        <button type="submit" className={primary} disabled={text.trim().length < 3 || sending}>
          {sending ? "Sending…" : "Send"}
        </button>
      </div>
    </form>
  );
}

const looksLikeBug = (text: string) => /error|broken|crash|fail|doesn.?t|can.?t|not working|blank|slow|nothing/i.test(text);

/** Files the conversation's first message as an issue in Intake, beside whatever Ash files itself. */
function FileFromChat({ asked, onCreate }: { asked: string; onCreate(draft: Draft): void }) {
  const [filed, setFiled] = useState(false);
  const title = asked || "Issue from a conversation with Ash";
  if (filed) return <span className="text-[13px] font-medium text-tilde-muted">Filed in Intake</span>;
  return (
    <button
      type="button"
      className="inline-flex h-7 items-center rounded-lg bg-tilde-accent px-2.5 text-[13px] font-medium text-white hover:brightness-110"
      onClick={() => {
        const bug = looksLikeBug(title);
        onCreate({
          title: title.length > 80 ? `${title.slice(0, 77)}…` : title,
          description: "",
          type: bug ? "bug" : "feature",
          severity: bug ? "P2" : undefined,
          fromAsh: [{ from: "person", name: "You", text: title, at: new Date().toISOString() }],
        });
        setFiled(true);
      }}
    >
      Create issue from this
    </button>
  );
}
