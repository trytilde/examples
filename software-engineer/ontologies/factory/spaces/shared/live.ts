// How the spaces read: everything on screen is a realtime view (`useLive`), and a grid is a
// window of its query from the top that widens as the user scrolls (`useGridRows`). Nothing polls.
import type { DescMethodServerStreaming, DescMethodUnary } from "@bufbuild/protobuf";
import { type ReadRef, type RealtimeRef, type RequestOf, type ResultOf, useRead, useRealtime } from "@trytilde/spaces";
import { useEffect, useRef, useState } from "react";
import type { Condition } from "./query.ts";

// Row shapes of the ontology's grid reads (../../reads.ts) as the contract delivers them: int64
// as bigint, absent for null. The generated messages are assignable to these.
export type ThreadRow = {
  id: string;
  title: string;
  agent: string;
  agentId: string;
  stage?: string;
  issue?: string;
  issueKey?: string;
  issueTitle?: string;
  severity?: string;
  repo: string;
  status: string;
  activity: string;
  pullRequest?: string;
  model: string;
  tokens: bigint;
  costUsd: number;
  startedAt: string;
  lastActivityAt: string;
};

export type PullRow = {
  id: string;
  number: bigint;
  title: string;
  repo: string;
  agent: string;
  issue?: string;
  branch: string;
  checks: string;
  review: string;
  findings: bigint;
  additions: bigint;
  deletions: bigint;
  files: bigint;
  openedAt: string;
  updatedAt: string;
  state: string;
};

const requestKey = (request: unknown) => JSON.stringify(request, (_, v) => (typeof v === "bigint" ? `${v}n` : v));

export type Live<T> = {
  /** The result of this request; undefined until its first push (and when it is null). */
  data: T | undefined;
  /** The last result of any request of this hook: what a grid keeps showing while its window widens. */
  last: T | undefined;
  /** The stream is open and its result is null: the thing does not exist. */
  missing: boolean;
  error: ReturnType<typeof useRealtime>["error"];
  live: boolean;
};

/**
 * `useRealtime`, also keeping the previous request's result (`last`) while a new request's
 * first result is on its way, so a grid does not blank between searches.
 */
export function useLive<M extends DescMethodServerStreaming>(ref: RealtimeRef<M>, request: RequestOf<M>): Live<ResultOf<M>> {
  const raw = useRealtime(ref, request);
  const key = requestKey(request);
  const kept = useRef<{ key: string; data: ResultOf<M> | undefined; seen: unknown }>({ key: "", data: undefined, seen: undefined });
  if (raw.data !== kept.current.seen) kept.current = raw.data === undefined ? { ...kept.current, seen: raw.data } : { key, data: raw.data, seen: raw.data };
  const fresh = kept.current.key === key;
  return {
    data: fresh ? kept.current.data : undefined,
    last: kept.current.data,
    missing: raw.live && raw.data === undefined && !fresh,
    error: raw.error,
    live: raw.live,
  };
}

/** A grid's query, without its window: the search, the status filter, the sort and the scope. */
export type GridQuery = { text: string; conditions: Condition[]; filter: string; sort: { id: string; desc: boolean }; repos?: string[] };
type GridPage<R> = { rows: R[]; nextCursor: string; facets: { [status: string]: number }; total: bigint };

const PAGE = 50;
/** The reads' page limit: the live window never grows past it. */
const MAX_WINDOW = 500;

/**
 * A grid's rows, live. `watch` is subscribed with the query and a window of rows from the top;
 * every push replaces them, the facets and the total. Asking for more widens the window by a
 * page (a new subscription, whose first push is the whole window again); past `MAX_WINDOW`, rows
 * page in once through `list`'s cursor and stay as loaded. A new query starts over.
 */
// The grids' handlers share one input and page shape but are distinct generated types,
// so the refs are taken loosely and the row type is the caller's.
// deno-lint-ignore no-explicit-any
export function useGridRows<R>(watch: RealtimeRef<any>, list: ReadRef<any>, query: GridQuery) {
  const key = JSON.stringify(query);
  const start = { key, window: PAGE, extra: [] as R[], extraCursor: "", fetching: "" };
  const [state, setState] = useState(start);
  const s = state.key === key ? state : start;
  if (s !== state) setState(s);

  const input = { text: query.text, conditions: query.conditions, filter: query.filter, sort: query.sort, repos: query.repos };
  const live = useLive(watch as RealtimeRef<DescMethodServerStreaming>, { input: { ...input, cursor: "", pageSize: BigInt(s.window) } } as never);
  const page = live.last as GridPage<R> | undefined;
  const more = useRead(list as ReadRef<DescMethodUnary>, { input: { ...input, cursor: s.fetching, pageSize: BigInt(PAGE) } } as never, {
    enabled: !!s.fetching,
  });
  // `useRead` keeps its previous page while the next loads: each page is appended once.
  const appended = useRef<unknown>(undefined);
  useEffect(() => {
    if (!s.fetching || more.loading || more.data === appended.current) {
      if (!s.fetching) appended.current = more.data;
      return;
    }
    appended.current = more.data;
    const next = more.data as GridPage<R> | undefined;
    if (next) setState((c) => (c.key === key ? { ...c, extra: [...c.extra, ...next.rows], extraCursor: next.nextCursor, fetching: "" } : c));
    // deno-lint-ignore react-hooks/exhaustive-deps
  }, [more.data, more.loading, s.fetching, key]);

  const nextCursor = s.extra.length ? s.extraCursor : (page?.nextCursor ?? "");
  const error = live.error ?? (s.fetching ? more.error : undefined);
  const busy = live.data === undefined || (!!s.fetching && !more.error);
  return {
    rows: page ? (s.extra.length ? [...page.rows, ...s.extra] : page.rows) : [],
    facets: page?.facets ?? {},
    total: Number(page?.total ?? 0),
    /** Nothing has arrived yet for any query. */
    loading: page === undefined && !live.error,
    busy,
    error,
    live: live.live,
    hasNext: !!nextCursor,
    more: () => {
      if (!nextCursor || busy) return;
      if (s.window < MAX_WINDOW) setState({ ...s, window: Math.min(MAX_WINDOW, s.window + PAGE) });
      else if (s.fetching) more.refetch();
      else setState({ ...s, fetching: nextCursor });
    },
  };
}
