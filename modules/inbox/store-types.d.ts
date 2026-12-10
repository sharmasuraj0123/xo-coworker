import type { inboxApi } from "../../core/platform/inbox-response.js";
import type { projectSharingApi } from "../../core/platform/project-sharing-response.js";
import type { ScheduleApi } from "../../core/platform/schedule-response-types.d.ts";
import type { Status as GithubStatus } from "../../core/platform/github-auth-types.d.ts";
import type { VercelStatus, DriveKind, DriveRemotes } from "../../core/platform/connector-response-types.d.ts";
import type { ComposioToolkits } from "../../core/platform/composio-response-types.d.ts";
import type { ConnectorReads, Entry, InboxItem, JobReads } from "./types";

export interface InboxApis {
  inbox: Pick<typeof inboxApi, "list" | "set" | "setMany" | "remove">;
  schedules: Pick<ScheduleApi, "schedules" | "scheduleRuns">;
  sharing: Pick<typeof projectSharingApi, "apply" | "check">;
  connectors: {
    github(signal: AbortSignal): Promise<GithubStatus>;
    vercel(signal: AbortSignal): Promise<VercelStatus>;
    drive(kind: DriveKind, signal: AbortSignal): Promise<DriveRemotes>;
    apps(signal: AbortSignal): Promise<ComposioToolkits>;
  };
}

export interface StoreDeps {
  api: InboxApis;
  signal: AbortSignal;
  announce(words: string): void;
  /** The words for a failed request, given what to say when it has none. */
  failure(error: unknown, words: string): string;
  now?: () => number;
}

export interface InboxState {
  open: InboxItem[] | null;
  done: InboxItem[] | null;
  connectors: ConnectorReads;
  jobs: JobReads;
  failed: string;
  checking: boolean;
  busy: Set<string>;
}

export interface InboxStore {
  readonly state: InboxState;
  watch(fn: () => void): () => void;
  entries(view: "open" | "done"): Entry[];
  readBadge(): Promise<void>;
  fresh(done: boolean): void;
  check(done: boolean): Promise<void>;
  done(id: string): Promise<void>;
  remove(id: string): Promise<void>;
  doneAll(ids: string[]): Promise<void>;
  apply(id: string, project: string): Promise<void>;
  recheck(id: string): Promise<void>;
}
