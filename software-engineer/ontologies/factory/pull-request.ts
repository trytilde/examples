// The PullRequest transactional view: one cell per pull request (`pull_request:<owner/repo#n>`)
// holding the pull request (GitHub webhooks), its latest check per name, and what the factory's
// Reviewer agent concluded: reviews (verdict, rating out of 5, round, model) and their findings.
// GitHub's own review decision (people's approvals) stays GitHub's; the factory's verdict is
// ontology-owned, recorded by the Reviewer with `recordReview`.
//
// `pullRequestFiles` reads the changed files (unified diff hunks) and the repository tree live
// from GitHub's REST API: diffs are too big and too short-lived for the lake.
import { z } from "zod";
import { action, object, read, sql, transactionalView } from "@trytilde/ontology";
import { connections } from "./connections.ts";
import { elements, raw, recomputedCellTable, t } from "./lib.ts";
import { githubCheckRuns, githubPulls, githubReviews } from "./sources/github.ts";

const GITHUB_API = "https://api.github.com";

const prKey = (repo: string, number: string) => `(${repo}) || '#' || (${number})`;

export const pullRows = recomputedCellTable({
  name: "pull_rows",
  key: "pr_key",
  description: "GitHub pull requests with GitHub's review decision (latest review per reviewer).",
  columns: {
    pr_key: t.string(),
    repository: t.string(),
    number: t.int(),
    title: t.string(),
    url: t.string(),
    state: t.string(),
    draft: t.bool(),
    author: t.string(),
    branch: t.string(),
    base: t.string(),
    head_sha: t.string(),
    additions: t.int(),
    deletions: t.int(),
    files: t.int(),
    opened_at: t.timestamp(),
    updated_at: t.timestamp(),
    merged_at: t.timestamp().optional(),
    closed_at: t.timestamp().optional(),
    github_review: t.string(),
  },
  rows: ({ ref, filter }) =>
    sql`WITH pr AS (
    SELECT _key AS pr_key, (payload->'repository'->>'full_name') AS repository, (payload->'pull_request') AS p
    FROM ${ref(githubPulls)} WHERE ${filter("_key")}
),
rv AS (
    SELECT ${{ sql: prKey("payload->'repository'->>'full_name'", "payload->'pull_request'->>'number'") }} AS pr_key,
           (payload->'review'->'user'->>'login') AS reviewer, upper(payload->'review'->>'state') AS state, _newest
    FROM ${ref(githubReviews)}
),
decided AS (
    SELECT pr_key,
           CASE WHEN bool_or(state = 'CHANGES_REQUESTED') THEN 'changes_requested' WHEN bool_or(state = 'APPROVED') THEN 'approved' ELSE 'pending' END AS github_review
    FROM (SELECT DISTINCT ON (pr_key, reviewer) * FROM rv WHERE state IN ('APPROVED', 'CHANGES_REQUESTED', 'DISMISSED') AND pr_key IN (SELECT pr_key FROM pr)
          ORDER BY pr_key, reviewer, _newest DESC NULLS LAST) latest_by_reviewer
    GROUP BY 1
)
SELECT pr.pr_key, pr.repository, CAST((p->>'number') AS INTEGER) AS number, (p->>'title') AS title, (p->>'html_url') AS url,
       CASE WHEN (p->>'merged_at') IS NOT NULL THEN 'merged' WHEN (p->>'state') = 'closed' THEN 'closed' ELSE 'open' END AS state,
       coalesce(CAST((p->>'draft') AS BOOLEAN), false) AS draft, (p->'user'->>'login') AS author,
       (p->'head'->>'ref') AS branch, (p->'base'->>'ref') AS base, (p->'head'->>'sha') AS head_sha,
       coalesce(CAST((p->>'additions') AS INTEGER), 0) AS additions, coalesce(CAST((p->>'deletions') AS INTEGER), 0) AS deletions,
       coalesce(CAST((p->>'changed_files') AS INTEGER), 0) AS files,
       CAST((p->>'created_at') AS TIMESTAMPTZ) AS opened_at, CAST((p->>'updated_at') AS TIMESTAMPTZ) AS updated_at,
       CAST((p->>'merged_at') AS TIMESTAMPTZ) AS merged_at, CAST((p->>'closed_at') AS TIMESTAMPTZ) AS closed_at,
       coalesce(d.github_review, 'pending') AS github_review
FROM pr LEFT JOIN decided d USING (pr_key)`,
  touched: ({ changes }) =>
    sql`SELECT _key AS k FROM ${changes(githubPulls)} AS changed
UNION SELECT ${{ sql: prKey("payload->'repository'->>'full_name'", "payload->'pull_request'->>'number'") }} FROM ${changes(githubReviews)} AS changed`,
});

/** The latest run of each check name on a pull request (a check run lists the pull requests of its head). */
export const pullChecks = recomputedCellTable({
  name: "pull_checks",
  key: "check_key",
  partition: "pr_key",
  description: "The latest check run per name on each pull request.",
  columns: {
    check_key: t.string(),
    pr_key: t.string(),
    name: t.string(),
    status: t.string(),
    url: t.string().optional(),
    completed_at: t.timestamp().optional(),
  },
  rows: ({ ref, filter }) =>
    sql`WITH cr AS (
    SELECT ${{ sql: prKey("r.payload->'repository'->>'full_name'", "pr.value->>'number'") }} AS pr_key, (r.payload->'check_run') AS c, r._newest
    FROM ${ref(githubCheckRuns)} r, ${raw(elements("r.payload->'check_run'->'pull_requests'"))} AS pr
)
SELECT DISTINCT ON (pr_key, (c->>'name')) pr_key || '/' || (c->>'name') AS check_key, pr_key, (c->>'name') AS name,
       CASE WHEN (c->>'status') <> 'completed' THEN 'pending'
            WHEN (c->>'conclusion') IN ('success', 'neutral', 'skipped') THEN 'passing' ELSE 'failing' END AS status,
       (c->>'html_url') AS url, CAST((c->>'completed_at') AS TIMESTAMPTZ) AS completed_at
FROM cr WHERE ${filter("pr_key")}
ORDER BY pr_key, (c->>'name'), _newest DESC NULLS LAST`,
  touched: ({ changes }) =>
    sql`SELECT ${{ sql: prKey("r.payload->'repository'->>'full_name'", "pr.value->>'number'") }} AS k
FROM ${changes(githubCheckRuns)} r, ${raw(elements("r.payload->'check_run'->'pull_requests'"))} AS pr`,
});

export const PullRequest = object("PullRequest", {
  id: "pull_request",
  description: "A GitHub pull request (`owner/repo#number`).",
  key: "prKey",
  source: pullRows,
  properties: {
    prKey: t.string().map(sql`pr_key`),
    repository: t.string().map(sql`repository`).describe("`owner/name`"),
    number: t.int().map(sql`number`),
    title: t.string().map(sql`title`),
    url: t.string().map(sql`url`),
    state: t.enum("open", "merged", "closed").map(sql`state`),
    draft: t.bool().map(sql`draft`),
    author: t.string().map(sql`author`),
    branch: t.string().map(sql`branch`),
    base: t.string().map(sql`base`),
    headSha: t.string().map(sql`head_sha`),
    additions: t.int().map(sql`additions`),
    deletions: t.int().map(sql`deletions`),
    files: t.int().map(sql`files`),
    openedAt: t.timestamp().map(sql`opened_at`),
    updatedAt: t.timestamp().map(sql`updated_at`),
    mergedAt: t.timestamp().optional().map(sql`merged_at`),
    closedAt: t.timestamp().optional().map(sql`closed_at`),
    githubReview: t.enum("approved", "changes_requested", "pending").map(sql`github_review`),
  },
});

export const Check = object("Check", {
  id: "check",
  description: "The latest run of one CI check on a pull request.",
  key: "checkKey",
  source: pullChecks,
  properties: {
    checkKey: t.string().map(sql`check_key`),
    pullRequest: t.ref("PullRequest").map(sql`pr_key`),
    name: t.string().map(sql`name`),
    status: t.enum("passing", "failing", "pending").map(sql`status`),
    url: t.string().optional().map(sql`url`),
    completedAt: t.timestamp().optional().map(sql`completed_at`),
  },
});

/** Ontology-owned: one round of the factory reviewer's review. */
export const Review = object("Review", {
  id: "review",
  description: "The factory reviewer agent's review of a pull request: verdict, rating out of 5 and round.",
  key: "reviewId",
  properties: {
    reviewId: t.string(),
    pullRequest: t.ref("PullRequest"),
    verdict: t.enum("approved", "changes_requested"),
    rating: t.float().describe("Out of 5"),
    round: t.int(),
    model: t.string(),
    reviewer: t.string().describe("The reviewing principal (`agent:<name>`)"),
    summary: t.string(),
    reviewedAt: t.timestamp(),
  },
});

/** Ontology-owned: one thing a review found. */
export const Finding = object("Finding", {
  id: "finding",
  description: "An issue a review found at a file and line; blocking findings must be resolved before merging.",
  key: "findingId",
  properties: {
    findingId: t.string(),
    review: t.ref("Review"),
    pullRequest: t.ref("PullRequest"),
    severity: t.enum("blocking", "suggestion"),
    path: t.string(),
    line: t.int(),
    text: t.string(),
    resolved: t.bool().default(false),
  },
});

export const PullRequestView = transactionalView("PullRequest", {
  key: "pr_key",
  tables: { pulls: pullRows, checks: pullChecks },
  dependsOn: { objects: [PullRequest, Check, Review, Finding] },
});

const FindingInput = z.object({
  severity: z.enum(["blocking", "suggestion"]),
  path: z.string().min(1).max(500),
  line: z.number().int().min(0),
  text: z.string().min(1).max(4000),
});

export const recordReview = action("recordReview", {
  description: "Record the factory reviewer's review of the pull request with its findings (the next round).",
  view: PullRequestView,
  kind: "txWrite",
  input: z.object({
    verdict: z.enum(["approved", "changes_requested"]),
    rating: z.number().min(0).max(5),
    model: z.string().min(1).max(100),
    summary: z.string().max(8000),
    findings: z.array(FindingInput).max(100),
  }),
  output: z.object({ reviewId: z.string(), round: z.number().int() }),
  reads: [PullRequest, Review],
  edits: [Review, Finding],
  handler: ({ input, view, ctx }) => {
    const pull = view.get(PullRequest, view.key)!;
    ctx.require(pull.state === "open", "the pull request is not open");
    ctx.require(input.verdict === "changes_requested" || !input.findings.some((f) => f.severity === "blocking"), "an approval cannot carry blocking findings");
    const round = view.all(Review).length + 1;
    const reviewId = ctx.create(Review, {
      pullRequest: view.key,
      verdict: input.verdict,
      rating: input.rating,
      round,
      model: input.model,
      reviewer: ctx.principal.act[0] ?? ctx.principal.sub,
      summary: input.summary,
      reviewedAt: new Date().toISOString(),
    });
    for (const finding of input.findings) ctx.create(Finding, { ...finding, review: reviewId, pullRequest: view.key, resolved: false });
    return { reviewId, round };
  },
});

export const resolveFinding = action("resolveFinding", {
  description: "Mark a review finding resolved (fixed, or answered).",
  view: PullRequestView,
  kind: "txWrite",
  input: z.object({ finding: z.string() }),
  output: z.null(),
  reads: [Finding],
  edits: [Finding.resolved],
  handler: ({ input, view, ctx }) => {
    const finding = view.get(Finding, input.finding);
    if (!finding) return ctx.fail("no such finding on this pull request");
    ctx.update(Finding, input.finding, { resolved: true });
    return null;
  },
});

const FileChange = z.object({
  path: z.string(),
  status: z.enum(["added", "modified", "deleted"]),
  additions: z.number().int(),
  deletions: z.number().int(),
  patch: z.string(),
});

/** GitHub's statuses, folded into the three the diff view draws. */
const fileStatus = (status: string): "added" | "modified" | "deleted" => (status === "added" ? "added" : status === "removed" ? "deleted" : "modified");

export const pullRequestFiles = read("pullRequestFiles", {
  description: "The pull request's changed files with unified diff hunks, and the files of its head branch (live from GitHub).",
  view: PullRequestView,
  kind: "txRead",
  input: z.object({}),
  output: z.object({ changes: z.array(FileChange), files: z.array(z.string()) }),
  reads: [PullRequest],
  handler: async ({ view, ctx }) => {
    const pull = view.get(PullRequest, view.key)!;
    const api = `${GITHUB_API}/repos/${pull.repository}`;
    const headers = { accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" };
    const get = async (url: string) => {
      // The runtime sets the bound GitHub account's token; the handler never sees it.
      const response = await ctx.fetch(url, { headers }, { auth: connections.github });
      if (!response.ok) return ctx.fail(`GitHub answered ${response.status}`);
      return response.json();
    };
    const [changed, tree] = await Promise.all([
      get(`${api}/pulls/${pull.number}/files?per_page=100`) as Promise<{ filename: string; status: string; additions: number; deletions: number; patch?: string }[]>,
      get(`${api}/git/trees/${pull.headSha}?recursive=1`) as Promise<{ tree: { path: string; type: string }[] }>,
    ]);
    return {
      changes: changed.map((f) => ({ path: f.filename, status: fileStatus(f.status), additions: f.additions, deletions: f.deletions, patch: f.patch ?? "" })),
      files: tree.tree.filter((entry) => entry.type === "blob").map((entry) => entry.path).slice(0, 5000),
    };
  },
});

export const pullRequestActions = [recordReview, resolveFinding];
export const pullRequestReads = [pullRequestFiles];
