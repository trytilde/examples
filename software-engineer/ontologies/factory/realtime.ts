// Realtime views: every live surface of the spaces subscribes to the read of the same surface,
// re-run by the runtime when a table it watches changes and pushed when its result changed. A
// subscriber gets the full result first, on every (re)connect, so nothing polls.
import { realtime } from "@trytilde/ontology";
import { ConversationLine, Factory, NativeIssue, Repository, StageSettings, TrackerMapping } from "./factory.ts";
import { boardRows, pullGrid, threadGrid } from "./grids.ts";
import { Incident } from "./incident.ts";
import { Issue, Reference, StageRun } from "./issue.ts";
import { Check, Finding, Review } from "./pull-request.ts";
import { getFactorySpec, getIssueSpec, getPullRequestSpec, listBoardSpec, listPullRequestsSpec, listThreadsSpec } from "./reads.ts";

export const watchBoard = realtime("watchBoard", { ...listBoardSpec, watch: [boardRows, pullGrid] });
export const watchIssue = realtime("watchIssue", { ...getIssueSpec, watch: [boardRows, pullGrid, Issue, Incident, StageRun, Reference, NativeIssue, ConversationLine] });
export const watchFactory = realtime("watchFactory", { ...getFactorySpec, watch: [Factory, StageSettings, TrackerMapping, Repository, boardRows] });
export const watchThreads = realtime("watchThreads", { ...listThreadsSpec, watch: [threadGrid] });
export const watchPullRequests = realtime("watchPullRequests", { ...listPullRequestsSpec, watch: [pullGrid] });
export const watchPullRequest = realtime("watchPullRequest", { ...getPullRequestSpec, watch: [pullGrid, threadGrid, Check, Review, Finding] });

export const liveViews = [watchBoard, watchIssue, watchFactory, watchThreads, watchPullRequests, watchPullRequest];
