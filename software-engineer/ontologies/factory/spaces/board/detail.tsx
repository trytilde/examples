/** @jsxImportSource react */
// An issue's detail on the board: its state, type and severity, where it came from (and, for a
// chat issue, the conversation Ash filed it from), the agents that worked it (each opens its chat
// with the agent in a panel beside this one), its plan and pull request and what triage attached.
// Typography and spacing follow BoardUI's project board detail (see shared/pane.tsx).
import { AgentChat } from "@trytilde/spaces/chat";
import { AnimatePresence, motion } from "motion/react";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { AgentAvatar } from "../shared/agent-avatar.tsx";
import { BrandIcon } from "../shared/brands.tsx";
import { date } from "../shared/format.ts";
import { type AgentRole, type FactoryIssue, channelName, groupOf, type IssueType, lifecycleAgents, RunDot, runLabels, sources, stageLabel, stateLabel, TypePill, types } from "../shared/factory.tsx";
import { Markdown } from "../shared/markdown.tsx";
import { CloseButton, Code, Facts, Pane, Section } from "../shared/pane.tsx";
import { cx, Time, Verdict } from "../shared/ui.tsx";
import { Priority } from "./cards.tsx";

const Chip = ({ className, children }: { className?: string; children: ReactNode }) => (
  <span className={cx("inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[13px] leading-[18px] font-medium whitespace-nowrap", className ?? "bg-tilde-line/60")}>{children}</span>
);

const Avatar = ({ name, ash }: { name: string; ash?: boolean }) => (
  <span
    aria-hidden="true"
    className={cx("flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold", ash ? "bg-tilde-series-3/20 text-tilde-series-3" : "bg-tilde-line text-tilde-muted")}
  >
    {name.replace(/^@/, "").charAt(0).toUpperCase()}
  </span>
);

const Arrow = ({ className }: { className?: string }) => (
  <svg aria-hidden="true" viewBox="0 0 16 16" className={cx("size-3 shrink-0", className)} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 11l6-6M6 5h5v5" />
  </svg>
);

const pill = "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-tilde-line px-3 text-[13px] font-medium";

const pullDots = { open: "bg-tilde-good", draft: "bg-tilde-muted/60", merged: "bg-[#8250df]", closed: "bg-tilde-critical" };

/** The issue's pull request, once one is open: a link to it, with its state as a dot. */
function PullPill({ issue }: { issue: FactoryIssue }) {
  const pull = issue.pull;
  if (!pull?.url) return null;
  const state = pull.state === "open" && pull.draft ? "draft" : pull.state;
  return (
    <a href={pull.url} target="_blank" rel="noopener noreferrer" title={`Pull request #${pull.number}, ${state}`} className={cx(pill, "cursor-pointer transition-colors hover:bg-tilde-canvas")}>
      <BrandIcon name="github" />
      <span className="max-sm:hidden">{issue.repo}</span>#{pull.number}
      <span aria-label={state} className={cx("size-2 rounded-full", pullDots[state])} />
      <Arrow className="text-tilde-muted" />
    </a>
  );
}

/** The issue's source as a pill in the header: a link out when the source has the issue's page. */
function SourcePill({ issue }: { issue: FactoryIssue }) {
  const slack = issue.chat?.channel === "slack";
  const brand = slack ? "slack" : sources[issue.source].brand;
  const label = slack ? "Slack" : sources[issue.source].label;
  const body = (
    <>
      <BrandIcon name={brand} />
      {label}
    </>
  );
  return issue.url ? (
    <a href={issue.url} target="_blank" rel="noopener noreferrer" title={`Open in ${label}`} className={cx(pill, "cursor-pointer transition-colors hover:bg-tilde-canvas")}>
      {body}
      <Arrow className="text-tilde-muted" />
    </a>
  ) : (
    <span className={pill} title={`Created in ${label}`}>
      {body}
    </span>
  );
}

/**
 * One bordered table for every kind of reference: a mark, an optional muted lead (repo, folder),
 * the link in blue, an optional muted trail (a title), a small tag and a time.
 */
type RefRow = { key: string; mark: ReactNode; lead?: string; link: string; url: string; trail?: string; tag?: string; time?: string };
function RefTable({ label, empty, rows }: { label: string; empty: string; rows: RefRow[] }) {
  return (
    <Section label={label}>
      {rows.length === 0 ? (
        <p className="text-tilde-muted">{empty}</p>
      ) : (
        <ul aria-label={label} className="divide-y divide-tilde-line overflow-hidden rounded-lg border border-tilde-line">
          {rows.map((r) => (
            <li key={r.key} className="flex items-center gap-2.5 px-3 py-2">
              {r.mark}
              {r.lead && (
                <span className="w-28 shrink-0 truncate text-tilde-muted max-sm:w-20" title={r.lead}>
                  {r.lead}
                </span>
              )}
              <a href={r.url} target="_blank" rel="noopener noreferrer" title={r.url} className={cx("flex min-w-0 items-center gap-1 text-tilde-accent hover:underline", r.trail ? "max-w-[55%] shrink-0" : "flex-1")}>
                <span className="truncate">{r.link}</span>
                <Arrow />
              </a>
              {r.trail && (
                <span className="min-w-0 flex-1 truncate text-tilde-muted" title={r.trail}>
                  {r.trail}
                </span>
              )}
              {r.tag && <span className="shrink-0 rounded-md bg-tilde-line/60 px-1.5 text-[11px] leading-[18px] font-medium text-tilde-muted">{r.tag}</span>}
              {r.time && (
                <span className="shrink-0 text-[12px] text-tilde-muted/80 max-sm:hidden">
                  <Time value={r.time} />
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** Prose typography over the shared renderer's output, at the panel's 14/20 body. */
const prose = cx(
  "text-tilde-ink/90 [&_p]:leading-6",
  "[&_h3]:pt-3 [&_h3]:text-[15px] [&_h3]:leading-[22px] [&_h3]:text-tilde-ink [&_h4]:pt-2 [&_h4]:text-sm [&_h4]:text-tilde-ink",
  "[&_li]:leading-6 [&_li]:marker:text-tilde-muted [&_ol]:pl-6 [&_ul]:pl-6",
  "[&_code]:rounded-md [&_code]:border [&_code]:border-tilde-line [&_code]:bg-tilde-canvas [&_code]:px-1.5 [&_code]:py-px [&_code]:text-[12.5px]",
  "[&_pre]:rounded-lg [&_pre]:border [&_pre]:border-tilde-line [&_pre]:p-3 [&_pre]:text-[12.5px] [&_pre]:leading-5",
  "[&_blockquote]:border-l-[3px] [&_blockquote]:pl-3 [&_blockquote]:italic",
  "[&_table]:overflow-hidden [&_table]:rounded-lg [&_table]:text-[13px] [&_td]:px-2.5 [&_td]:py-1.5 [&_th]:bg-tilde-canvas [&_th]:px-2.5 [&_th]:py-1.5",
  "[&_a]:font-medium [&_a]:underline [&_a]:decoration-tilde-accent/30 [&_a]:underline-offset-2",
);

/** The description as markdown, clamped to about 12 lines (20px each) with a "Show more". */
function Description({ text }: { text: string }) {
  const body = useRef<HTMLDivElement>(null);
  const [long, setLong] = useState(false);
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    if (body.current) setLong(body.current.scrollHeight > 240 + 4);
  }, [text]);
  return (
    <div>
      <div
        ref={body}
        className={cx(prose, long && !open && "max-h-60 overflow-hidden [mask-image:linear-gradient(to_bottom,black_70%,transparent)]")}
      >
        <Markdown text={text} />
      </div>
      {long && (
        <button type="button" className="mt-1.5 text-[13px] font-medium text-tilde-accent hover:underline" onClick={() => setOpen((o) => !o)}>
          {open ? "Show less" : "Show more"}
        </button>
      )}
    </div>
  );
}

const domain = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

const linkMark = (
  <svg aria-hidden="true" viewBox="0 0 16 16" className="size-3.5 shrink-0 text-tilde-muted" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
    <path d="M6.5 9.5a3 3 0 0 0 4.2 0l2.1-2.1a3 3 0 0 0-4.2-4.2l-.7.7 M9.5 6.5a3 3 0 0 0-4.2 0L3.2 8.6a3 3 0 0 0 4.2 4.2l.7-.7" />
  </svg>
);

const wikiMark = (
  <svg aria-hidden="true" viewBox="0 0 16 16" className="size-3.5 shrink-0 text-tilde-muted" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
    <path d="M3 2.5h7l3 3v8H3z M10 2.5v3h3 M5.5 8.5h5 M5.5 11h5" />
  </svg>
);

/**
 * One pill per lifecycle agent, styled like Tilde's chat channel buttons. An agent with a thread on
 * the issue opens its chat; one without is disabled; the one working spins its avatar's orbit.
 */
function AgentPills({ issue, open, onOpen }: { issue: FactoryIssue; open?: AgentRole; onOpen(agent: AgentRole): void }) {
  return (
    <Section label="Agents">
      <div className="flex flex-wrap gap-2">
        {lifecycleAgents.map((a) => {
          const thread = issue.agentThreads?.find((t) => t.agent === a.id);
          return (
            <button
              key={a.id}
              type="button"
              disabled={!thread}
              aria-disabled={!thread}
              aria-pressed={open === a.id}
              title={thread ? (thread.working ? `${a.name} is working: open the chat` : `Open the chat with ${a.name}`) : "No conversation yet"}
              className={cx(
                "inline-flex h-9 items-center gap-2 rounded-full border bg-tilde-surface py-0 pr-3.5 pl-1.5 text-[13px] font-semibold",
                thread ? "cursor-pointer border-tilde-line shadow-sm transition-colors hover:bg-tilde-canvas" : "cursor-default border-dashed border-tilde-line opacity-45",
                open === a.id && "border-tilde-accent ring-2 ring-tilde-accent/20",
              )}
              onClick={() => onOpen(a.id)}
            >
              <AgentAvatar id={a.id} size={24} working={thread?.working} />
              {a.name}
              {thread?.working && <span aria-label="working" className="size-1.5 animate-pulse rounded-full bg-tilde-accent" />}
            </button>
          );
        })}
      </div>
    </Section>
  );
}

/** The chat with one agent on this issue, floating left of the detail panel (over it on a phone). */
function AgentChatPanel({ issue, agent, onClose }: { issue: FactoryIssue; agent: AgentRole; onClose(): void }) {
  const thread = issue.agentThreads?.find((t) => t.agent === agent);
  const name = lifecycleAgents.find((a) => a.id === agent)!.name;
  if (!thread) return null;
  return (
    <motion.section
      data-pane-companion
      aria-label={`Chat with ${name}`}
      initial={{ opacity: 0, scale: 0.98, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98, y: 8 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      className="absolute top-3 bottom-3 left-3 z-30 flex min-w-0 origin-top-right flex-col overflow-hidden rounded-2xl border border-tilde-line bg-tilde-surface text-sm leading-5 text-tilde-ink shadow-[0_12px_40px_-8px_rgb(0_0_0/0.18),0_2px_6px_rgb(0_0_0/0.06)] right-[calc(min(560px,_100%_-_1.5rem)_+_1.5rem)] max-sm:fixed max-sm:inset-2 max-sm:z-40"
    >
      <header className="flex shrink-0 items-center gap-2.5 border-b border-tilde-line px-5 py-3">
        <AgentAvatar id={agent} size={28} working={thread.working} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[15px] leading-5 font-semibold">{name}</h2>
          <p className="truncate text-[12px] text-tilde-muted">
            {thread.working ? "Working on " : "On "}
            <span className="font-mono">{issue.key}</span>
          </p>
        </div>
        <CloseButton onClick={onClose} label="Close chat" />
      </header>
      <div className="min-h-0 flex-1">
        <AgentChat key={thread.threadId} thread={thread.threadId} className="h-full" />
      </div>
    </motion.section>
  );
}

export function IssueDetail({
  issue,
  onClose,
  onClassify,
  onStart,
}: {
  issue: FactoryIssue;
  onClose(): void;
  /** A person corrected the type. */
  onClassify?(type: IssueType): void;
  /** A person asked for the stage's agent to start now. */
  onStart?(): void;
}) {
  // A correction replaces the type and marks it a person's, at once; the ontology's answer follows.
  const [corrected, setCorrected] = useState<IssueType>();
  const [editing, setEditing] = useState(false);
  const type = corrected ?? issue.type;
  const typeOrigin = corrected ? "person" : issue.typeOrigin;
  const place = issue.chat && `${channelName(issue.chat.channel)}${issue.chat.channel === "slack" ? ` ${issue.chat.place}` : ""}`;
  const failing = issue.run === "failed" || issue.run === "blocked";
  const [chatWith, setChatWith] = useState<AgentRole>();
  // A person can start what waits, or run a stage again once its run has stopped.
  const startable = !!onStart && issue.state !== "done" && issue.state !== "cancelled" && issue.run !== "running";

  return (
    <>
    <Pane
      title={issue.title}
      crumb={
        <>
          <span className="truncate">{groupOf(issue)}</span>
          <span aria-hidden="true">›</span>
          <span className="shrink-0 font-mono text-[12px]">{issue.key}</span>
        </>
      }
      actions={
        <>
          <PullPill issue={issue} />
          <SourcePill issue={issue} />
        </>
      }
      onClose={onClose}
      loading={false}
    >
      <div className="-mt-4 space-y-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <Chip>{stateLabel(issue.state)}</Chip>
        <button
          type="button"
          aria-label={typeOrigin === "classifier" ? "Correct" : "Change"}
          title={typeOrigin === "classifier" ? "The classifier set this type: correct it" : "Change the type"}
          className="rounded-full hover:opacity-80"
          onClick={() => setEditing((e) => !e)}
        >
          <TypePill type={type} origin={typeOrigin} className="h-6 px-2.5 text-[12px]" />
        </button>
        {issue.severity && <Priority severity={issue.severity} />}
        <Chip className={cx("bg-transparent px-0", failing ? "text-tilde-critical" : "text-tilde-muted")}>
          <RunDot run={issue.run} />
          {runLabels[issue.run]}
        </Chip>
      </div>
        {editing && (
          <div role="radiogroup" aria-label="Issue type" className="flex flex-wrap gap-1.5">
            {types.map((t) => (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={t.id === type}
                className={cx(
                  "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[13px]",
                  t.id === type ? "border-tilde-accent bg-tilde-accent/10" : "border-tilde-line hover:border-tilde-muted/60",
                )}
                onClick={() => {
                  const unchanged = t.id === issue.type && issue.typeOrigin !== "classifier";
                  setCorrected(unchanged ? undefined : t.id);
                  if (!unchanged) onClassify?.(t.id);
                  setEditing(false);
                }}
              >
                <span aria-hidden="true" className={cx("size-1.5 rounded-full", t.dot)} />
                {t.label}
              </button>
            ))}
          </div>
        )}
      </div>




      <AgentPills issue={issue} open={chatWith} onOpen={setChatWith} />

      {issue.description && (
        <Section label="Description">
          <Description text={issue.description} />
        </Section>
      )}
      {issue.plan && (
        <Section label="Plan">
          <Description text={issue.plan} />
        </Section>
      )}
      {issue.attachments && issue.attachments.length > 0 && (
        <Section label="Attachments">
          <ul aria-label="Attachments" className="flex flex-wrap gap-1.5">
            {issue.attachments.map((a) => (
              <li key={a.url}>
                <a href={a.url} target="_blank" rel="noopener noreferrer" title={a.url} className="inline-flex h-7 max-w-64 items-center gap-1.5 rounded-full border border-tilde-line px-2.5 text-[13px] font-medium transition-colors hover:bg-tilde-canvas">
                  {linkMark}
                  <span className="truncate">{a.label || domain(a.url)}</span>
                  <Arrow className="text-tilde-muted" />
                </a>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Facts
          rows={[
            [
              "Created by",
              issue.chat ? (
                <span>
                  {issue.reporter ?? "Someone"} <span className="font-normal text-tilde-muted">via</span> Ash <span className="font-normal text-tilde-muted">in</span> {place}
                </span>
              ) : (
                issue.reporter
              ),
            ],
            [
              "Labels",
              issue.labels.length > 0 && (
                <span className="flex flex-wrap gap-1">
                  {issue.labels.map((l) => (
                    <span key={l} className="rounded-md bg-tilde-line/60 px-1.5 font-mono text-[12px] font-normal">
                      {l}
                    </span>
                  ))}
                </span>
              ),
            ],
            ["Created", date(issue.createdAt)],
            ["Updated", <Time value={issue.updatedAt} />],
          ]}
        />

      {issue.chat && (
        <Section label={`Conversation in ${place}`}>
          <ol aria-label="Conversation" className="space-y-4">
            {issue.chat.transcript.map((line, i) => (
              <li key={i} className="space-y-1">
                <div className="flex items-center gap-2">
                  <Avatar name={line.name} ash={line.from === "ash"} />
                  <span className="font-medium">{line.name}</span>
                  <span className="text-[13px] text-tilde-muted/80">
                    <Time value={line.at} /> ago
                  </span>
                </div>
                <p className="ml-3 border-l border-tilde-line pl-5 whitespace-pre-wrap text-tilde-ink/85">{line.text}</p>
              </li>
            ))}
          </ol>
        </Section>
      )}

      <Section label="Activity">
        <div className="space-y-3 rounded-xl bg-tilde-canvas p-4">
          <div className="flex items-center gap-2">
            <RunDot run={issue.run} />
            <span className="font-medium">{runLabels[issue.run]}</span>
            {issue.agent && <span className="text-tilde-muted">· {issue.agent}</span>}
          </div>
          {issue.activity && <p className={cx(failing ? "text-tilde-critical" : "text-tilde-ink/85")}>{issue.activity}</p>}
          {issue.reason && <p className="whitespace-pre-wrap text-tilde-ink/85">{issue.reason}</p>}
          {startable && (
            <button type="button" className="tilde-button h-7 py-0 text-[13px]" onClick={onStart}>
              {issue.awaiting ? `Start ${stageLabel(issue.awaiting).toLowerCase()}` : issue.state === "intake" ? "Start triage" : `Start ${stateLabel(issue.state).toLowerCase()} again`}
            </button>
          )}
          {issue.threadId && (
            <p className="text-[13px] text-tilde-muted">
              Thread <Code>{issue.threadId}</Code>
            </p>
          )}
          {issue.pull && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-tilde-line bg-tilde-surface px-3 py-2">
              <span className="font-mono font-medium">#{issue.pull.number}</span>
              <span className="capitalize">{issue.pull.state}</span>
              {issue.pull.state === "open" && (
                <>
                  <span className="text-tilde-muted">checks {issue.pull.checks}</span>
                  <Verdict value={issue.pull.review} />
                </>
              )}
            </div>
          )}
        </div>
      </Section>

      <RefTable
        label="Incidents"
        empty="No related incidents."
        rows={(issue.relatedIncidents ?? []).map((r) => ({
          key: r.key,
          mark: <BrandIcon name={r.source} />,
          link: r.key,
          url: r.url,
          trail: r.title,
          tag: r.state,
          time: r.lastSeen,
        }))}
      />
      <RefTable
        label="Related issues"
        empty="No related issues yet."
        rows={(issue.relatedIssues ?? []).map((r) => ({ key: r.key, mark: <BrandIcon name={r.system} />, link: r.key, url: r.url, trail: r.title, tag: r.relation }))}
      />
      <RefTable
        label="Code references"
        empty="No code references yet."
        rows={(issue.codeRefs ?? []).map((r) => ({
          key: r.url,
          mark: <BrandIcon name={r.host} />,
          lead: r.repo,
          link: `${r.path}${r.line ? `#L${r.line}` : ""}`,
          url: r.url,
        }))}
      />
      <RefTable
        label="Wiki references"
        empty="No wiki pages linked yet."
        rows={(issue.wikiRefs ?? []).map((r) => ({ key: r.url, mark: wikiMark, lead: r.folder, link: r.page, url: r.url }))}
      />
      <RefTable
        label="PR references"
        empty="No related pull requests yet."
        rows={(issue.pullRefs ?? []).map((r) => ({
          key: r.url,
          mark: <BrandIcon name={r.host} />,
          lead: `${r.repo}#${r.number}`,
          link: r.title,
          url: r.url,
          tag: r.relation,
        }))}
      />
    </Pane>
    <AnimatePresence>{chatWith && <AgentChatPanel key={chatWith} issue={issue} agent={chatWith} onClose={() => setChatWith(undefined)} />}</AnimatePresence>
    </>
  );
}
