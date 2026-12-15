import type { InboxItem } from "../../core/platform/inbox-types.d.ts";
import type { Status as GithubStatus } from "../../core/platform/github-auth-types.d.ts";
import type { VercelStatus, DriveRemotes } from "../../core/platform/connector-response-types.d.ts";
import type { ComposioToolkits } from "../../core/platform/composio-response-types.d.ts";
import type { ScheduledJob, ScheduleRuns } from "../../core/platform/schedule-response-types.d.ts";
import type { InboxStore } from "./store-types";

/** The source filter's choices; "other" shows only under All. */
export type Source = "sharing" | "github" | "apps" | "automations" | "other";
export type Filter = "all" | Exclude<Source, "other">;
export type Group = "need" | "know";

export type Action =
  | { kind: "apply"; project: string }
  | { kind: "add" }
  | { kind: "check" }
  | { kind: "thread"; project: string; ask: string }
  | { kind: "reconnect" }
  | { kind: "open"; url: string };

export interface Entry {
  /** The server's item id, or a made-up one for what Cowork works out itself. */
  id: string;
  /** Only server items can be marked done or removed. */
  stored: boolean;
  at: number;
  source: Source;
  icon: string;
  title: string;
  detail: string[];
  quote: string;
  group: Group;
  action: Action | null;
  done: boolean;
  /** Where it came from on the web (a GitHub issue, an app's page), or "": its title opens it. */
  url: string;
}

/** What the connector reads gave; a read that failed is left out. */
export interface ConnectorReads {
  github?: GithubStatus;
  vercel?: VercelStatus;
  gdrive?: DriveRemotes;
  onedrive?: DriveRemotes;
  apps?: ComposioToolkits;
}

export interface JobReads {
  jobs: ScheduledJob[];
  runs: Map<string, ScheduleRuns>;
}

export type { InboxItem };

/** What the page needs from the module: the store and the ways out to other pages. */
export interface PageDeps {
  store: InboxStore;
  startThread(project: string, ask: string): void;
  addProject(): void;
  now?: () => number;
}

/** One paint of the page. */
export interface PageState {
  view: "open" | "done";
  filter: Filter;
  entries: Entry[] | null;
  failed: string;
  checking: boolean;
  busy: ReadonlySet<string>;
  openCount: number;
  now: number;
}
