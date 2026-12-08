/** @jsxImportSource react */
// Threads: the grid of the threads the factory's agents work in (`watchThreads`, more rows by
// `listThreads`' cursor): each stage run's and each incident triage's, with the issue it works,
// what it is doing and what it cost. A row opens the thread: its facts, and the conversation
// itself, where a person can read along, answer or interrupt.
import { listThreads, watchThreads } from "@tilde/contract";
import { AgentChat } from "@trytilde/spaces/chat";
import { useCallback, useState } from "react";
import { date, number, usd } from "../shared/format.ts";
import { type GridColumn, GridView, useGrid } from "../shared/grid.tsx";
import type { ThreadRow } from "../shared/live.ts";
import { Code, Facts, Pane, Section } from "../shared/pane.tsx";
import type { Field } from "../shared/query.ts";
import { Mono, Muted, Severity, Shell, Status, Text, threadStatuses, Time } from "../shared/ui.tsx";
import { stageLabel } from "../shared/factory.tsx";

export const title = "Threads";

const columns: GridColumn<ThreadRow>[] = [
  { id: "status", header: "Status", width: 104, sortable: true, fixed: true, cell: (r) => <Status options={threadStatuses} id={r.status} /> },

  { id: "severity", group: "Issue", header: "Sev", width: 48, sortable: true, cell: (r) => (r.severity ? <Severity value={r.severity} /> : <Muted />) },
  { id: "issueKey", group: "Issue", header: "Key", width: 124, cell: (r) => (r.issueKey ? <Mono value={r.issueKey} /> : <Muted />) },
  { id: "issueTitle", group: "Issue", header: "Issue", width: 280, cell: (r) => (r.issueTitle ? <Text value={r.issueTitle} /> : <Muted />) },
  { id: "repo", group: "Issue", header: "Repo", width: 128, sortable: true, cell: (r) => (r.repo ? <Text value={r.repo} /> : <Muted />) },

  { id: "agent", group: "Agent", header: "Agent", width: 88, sortable: true, cell: (r) => <Text value={r.agent} className="font-medium" /> },
  { id: "stage", group: "Agent", header: "Stage", width: 96, sortable: true, cell: (r) => (r.stage ? stageLabel(r.stage) : <Muted />) },
  { id: "activity", group: "Agent", header: "Now", width: 280, cell: (r) => <Text value={r.activity} className="text-tilde-muted" /> },
  { id: "pullRequest", group: "Agent", header: "PR", width: 132, cell: (r) => (r.pullRequest ? <Mono value={r.pullRequest} /> : <Muted />) },
  { id: "model", group: "Agent", header: "Model", width: 128, cell: (r) => (r.model ? <Mono value={r.model} /> : <Muted />) },
  { id: "tokens", group: "Agent", header: "Tokens", width: 88, sortable: true, align: "right", cell: (r) => number(Number(r.tokens)) },
  { id: "costUsd", group: "Agent", header: "Cost (USD)", width: 88, sortable: true, align: "right", cell: (r) => usd(r.costUsd) },
  { id: "startedAt", group: "Agent", header: "Started", width: 112, sortable: true, cell: (r) => date(r.startedAt) },
  { id: "lastActivityAt", group: "Agent", header: "Last active", width: 84, sortable: true, align: "right", cell: (r) => <Time value={r.lastActivityAt} /> },
];

const fields: Field[] = [
  { key: "status", column: "status", description: "Thread status", kind: "enum", values: threadStatuses.map((s) => s.id) },
  { key: "agent", column: "agent", description: "Agent", kind: "enum", values: ["Ash", "Triager", "Planner", "Engineer", "Reviewer", "Monitor"] },
  { key: "stage", column: "stage", description: "Stage", kind: "enum", values: ["triage", "planning", "in_progress", "review", "monitoring"] },
  { key: "issue", column: "issueKey", description: "Key of the issue the thread works", kind: "text" },
  { key: "title", column: "issueTitle", description: "Issue title contains", kind: "text" },
  { key: "severity", column: "severity", description: "Issue severity", kind: "enum", values: ["P0", "P1", "P2", "P3"] },
  { key: "repo", column: "repo", description: "Repository", kind: "text" },
  { key: "pr", column: "pullRequest", description: "Pull request (owner/repo#n)", kind: "text" },
  { key: "model", column: "model", description: "Model", kind: "enum" },
  { key: "tokens", column: "tokens", description: "Tokens, e.g. tokens:>1000000", kind: "number" },
  { key: "cost", column: "costUsd", description: "Cost in USD, e.g. cost:>5", kind: "number" },
  { key: "id", column: "id", description: "Thread ID", kind: "text" },
];

const rowId = (row: ThreadRow) => row.id;

export default function Threads() {
  const grid = useGrid<ThreadRow>(watchThreads, listThreads, fields, "lastActivityAt");
  const [selected, setSelected] = useState<string>();
  const close = useCallback(() => setSelected(undefined), []);
  const open = grid.data.rows.find((r) => r.id === selected);

  return (
    <Shell title={title} live={grid.data.live}>
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <GridView label="Threads" grid={grid} rows={grid.data.rows} columns={columns} fields={fields} statuses={threadStatuses} getRowId={rowId} onRowClick={(row) => setSelected(row.id)} selectedId={selected} />
        {open && <ThreadPane thread={open} onClose={close} />}
      </div>
    </Shell>
  );
}

export function ThreadPane({ thread, onClose }: { thread: ThreadRow; onClose(): void }) {
  return (
    <Pane title={thread.issueTitle ?? thread.title} status={<Status options={threadStatuses} id={thread.status} />} onClose={onClose} loading={false}>
      <Section label="Thread">
        <Facts
          rows={[
            ["Agent", thread.stage ? `${thread.agent} · ${stageLabel(thread.stage)}` : thread.agent],
            ["Now", thread.activity],
            ["Issue", thread.issueKey && <Code>{thread.issueKey}</Code>],
            ["Repository", thread.repo],
            ["Pull request", thread.pullRequest && <Code>{thread.pullRequest}</Code>],
            ["Started", date(thread.startedAt)],
            ["Last active", <Time value={thread.lastActivityAt} />],
            ["Usage", `${thread.model || "Model unknown"} · ${number(Number(thread.tokens))} tokens · $${usd(thread.costUsd)}`],
            ["Thread ID", <Code>{thread.id}</Code>],
          ]}
        />
      </Section>
      <Section label="Conversation">
        <div className="h-[28rem] overflow-hidden rounded-xl border border-tilde-line">
          <AgentChat key={thread.id} thread={thread.id} agent={thread.agentId} className="h-full" />
        </div>
      </Section>
    </Pane>
  );
}
