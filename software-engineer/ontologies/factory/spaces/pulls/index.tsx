/** @jsxImportSource react */
// Pull requests: the grid (`watchPullRequests`, more rows by `listPullRequests`' cursor) and a
// pull request's detail in a slide-out (`watchPullRequest`): its checks, the Reviewer's rounds
// and findings (`resolveFinding`), GitHub's own decision and the threads that worked its issue.
import { listPullRequests, resolveFinding, watchPullRequest, watchPullRequests } from "@tilde/contract";
import { useAction } from "@trytilde/spaces";
import { useCallback, useState } from "react";
import { date, number } from "../shared/format.ts";
import { type GridColumn, GridView, useGrid } from "../shared/grid.tsx";
import { type PullRow, useLive } from "../shared/live.ts";
import { CheckList, Code, External, Facts, FindingCard, Pane, Section, ThreadList, useOutcome } from "../shared/pane.tsx";
import type { Field } from "../shared/query.ts";
import { Checks, Mono, Muted, pullStatuses, Shell, Stars, Status, Text, Time, Verdict } from "../shared/ui.tsx";

export const title = "Pull requests";

const columns: GridColumn<PullRow>[] = [
  { id: "state", header: "State", width: 88, sortable: true, fixed: true, cell: (r) => <Status options={pullStatuses} id={r.state} /> },
  { id: "number", header: "PR", width: 64, sortable: true, fixed: true, cell: (r) => <Mono value={`#${r.number}`} /> },
  { id: "title", header: "Title", width: 320, sortable: true, cell: (r) => <Text value={r.title} className="font-medium" /> },
  { id: "repo", header: "Repo", width: 132, sortable: true, cell: (r) => <Text value={r.repo} /> },
  { id: "agent", header: "Agent", width: 96, cell: (r) => (r.agent ? <Text value={r.agent} /> : <Muted />) },
  { id: "branch", header: "Branch", width: 220, cell: (r) => <Mono value={r.branch} /> },
  { id: "checks", header: "Checks", width: 92, sortable: true, cell: (r) => <Checks value={r.checks} /> },
  { id: "review", header: "Review", width: 132, sortable: true, cell: (r) => <Verdict value={r.review} /> },
  { id: "findings", header: "Findings", width: 76, sortable: true, align: "right", cell: (r) => (r.findings ? <span className="font-medium">{number(r.findings)}</span> : <Muted />) },
  {
    id: "additions",
    header: "Diff",
    width: 112,
    sortable: true,
    align: "right",
    cell: (r) => (
      <span className="font-mono text-[11px]">
        <span className="text-tilde-good">+{number(r.additions)}</span> <span className="text-tilde-critical">−{number(r.deletions)}</span>
      </span>
    ),
  },
  { id: "files", header: "Files", width: 60, sortable: true, align: "right", cell: (r) => number(r.files) },
  { id: "openedAt", header: "Opened", width: 116, sortable: true, cell: (r) => date(r.openedAt) },
  { id: "updatedAt", header: "Updated", width: 80, sortable: true, align: "right", cell: (r) => <Time value={r.updatedAt} /> },
];

const fields: Field[] = [
  { key: "state", column: "state", description: "Pull request state", kind: "enum", values: pullStatuses.map((s) => s.id) },
  { key: "checks", column: "checks", description: "CI checks", kind: "enum", values: ["passing", "failing", "pending"] },
  { key: "review", column: "review", description: "Review state", kind: "enum", values: ["approved", "changes_requested", "pending"] },
  { key: "title", column: "title", description: "Title contains", kind: "text" },
  { key: "repo", column: "repo", description: "Repository", kind: "text" },
  { key: "branch", column: "branch", description: "Branch", kind: "text" },
  { key: "pr", column: "number", description: "Pull request number", kind: "number" },
  { key: "findings", column: "findings", description: "Reviewer findings", kind: "number" },
  { key: "files", column: "files", description: "Files changed", kind: "number" },
];

const rowId = (row: PullRow) => row.id;

export default function PullRequests() {
  const grid = useGrid<PullRow>(watchPullRequests, listPullRequests, fields, "updatedAt");
  const [selected, setSelected] = useState<string>();
  const close = useCallback(() => setSelected(undefined), []);
  return (
    <Shell title={title} live={grid.data.live}>
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <GridView label="Pull requests" grid={grid} columns={columns} fields={fields} statuses={pullStatuses} getRowId={rowId} onRowClick={(row) => setSelected(row.id)} selectedId={selected} />
        {selected && <PullPane key={selected} id={selected} onClose={close} />}
      </div>
    </Shell>
  );
}

export function PullPane({ id, onClose }: { id: string; onClose(): void }) {
  const view = useLive(watchPullRequest, { input: { id } });
  const resolve = useAction(resolveFinding);
  // A resolved finding arrives as a push of the pull request's view.
  const outcome = useOutcome();
  const data = view.data;
  const pull = data?.pull;
  const open = data?.findings.filter((f) => !f.resolved).length ?? 0;
  return (
    <Pane
      title={pull && `#${pull.number} · ${pull.title}`}
      status={pull && <Status options={pullStatuses} id={pull.state} />}
      onClose={onClose}
      loading={!pull}
      missing={view.missing ? "This pull request" : undefined}
      error={view.error}
    >
      {data && pull && (
        <>
          <Section label="Pull request">
            <Facts
              rows={[
                ["Pull request", <Code>{pull.id}</Code>],
                ["Branch", <Code>{`${pull.branch} → ${data.base}`}</Code>],
                ["Author", data.author],
                ["Opened by", pull.agent],
                ["Issue", pull.issue && <Code>{pull.issue}</Code>],
                ["Changes", `${number(pull.files)} files, +${number(pull.additions)} −${number(pull.deletions)}`],
                ["Opened", date(pull.openedAt)],
                ["Updated", <Time value={pull.updatedAt} />],
                ["On GitHub", data.url && <External href={data.url} />],
              ]}
            />
          </Section>

          <Section label="Decision">
            <Facts
              rows={[
                ["GitHub review", <Verdict value={data.githubReview} />],
                ["Reviewer", <Verdict value={pull.review} />],
                ["Checks", <Checks value={pull.checks} />],
              ]}
            />
          </Section>

          <Section label="Checks">
            <CheckList checks={data.checks} />
          </Section>

          <Section label="Reviewer's rounds">
            {data.reviews.length ? (
              data.reviews.map((review) => (
                <div key={review.id} className="space-y-0.5 rounded-tilde border border-tilde-line p-2">
                  <p className="flex flex-wrap items-center gap-x-2">
                    <span className="font-medium">Round {String(review.round)}</span>
                    <Verdict value={review.verdict} />
                    <Stars rating={review.rating} />
                    <span className="text-tilde-muted">
                      {review.model}, <Time value={review.reviewedAt} /> ago
                    </span>
                  </p>
                  {review.summary && <p className="whitespace-pre-wrap">{review.summary}</p>}
                </div>
              ))
            ) : (
              <p className="text-tilde-muted">Not reviewed yet.</p>
            )}
          </Section>

          <Section label={`Findings${data.findings.length ? ` · ${open} open of ${data.findings.length}` : ""}`}>
            {data.findings.length === 0 && <p className="text-tilde-muted">No findings.</p>}
            {data.findings.map((finding) => (
              <FindingCard
                key={finding.id}
                finding={finding}
                action={
                  <button
                    type="button"
                    className="tilde-button h-5 shrink-0 py-0 text-[11px]"
                    disabled={resolve.pending}
                    onClick={() => void outcome.run(resolve.run({ key: id, input: { finding: finding.id } }))}
                  >
                    Resolve
                  </button>
                }
              />
            ))}
            {outcome.message && (
              <p role="status" className="text-tilde-muted">
                {outcome.message}
              </p>
            )}
          </Section>

          <Section label="Threads">
            <ThreadList threads={data.threads} empty="No thread is behind it." />
          </Section>
        </>
      )}
    </Pane>
  );
}
