import type { RuntimeUsage } from "../../core/platform/usage-types.d.ts";
import type { Runtime } from "../../core/platform/runtime-response-types.d.ts";
import type { SessionsReport } from "../../core/platform/sessions-types.d.ts";

export type TokenPart = { label: string; n: number };
export type Trend = {
  days: string[];
  agents: string[];
  tokens: Map<string, number[]>;
  sessions: Map<string, number[]>;
  cost: (number | null)[];
  costPartial: boolean[];
  /** The earliest day in range with any record, or "". */
  first: string;
};

export type UsageTab = "overview" | "sessions" | "trends";

/** The Sessions and Trends tabs: xo-space's session telemetry, read once when either first opens. */
export interface SessionsState {
  report: SessionsReport | null;
  error: string;
  query: string;
  /** The open row's session key, or "". */
  open: string;
  /** How many rows the table shows. */
  limit: number;
  /** The session whose ID was last copied, and whether the browser refused it. */
  copied: string;
  copyRefused: boolean;
  /** Trends shows its days as a table, not a chart. */
  table: boolean;
}

export interface UsagePart {
  name: string;
  usage: RuntimeUsage;
}

export interface UsageState {
  tab: UsageTab;
  sessions: SessionsState;
  days: number;
  /** The days the numbers on screen cover: the last period read, until a new one lands. */
  shown: number;
  /** A new read is under way while the last board stays on screen. */
  refreshing: boolean;
  codexRetrying?: boolean;
  parts: UsagePart[] | null;
  failed: { name: string; message: string; action?: "retry" }[];
  signInNotes: { name: string; signedIn: false | null }[];
  waiting: string[];
  stale: string[];
}

export interface UsageHost {
  paint(id: string, html: string): void;
}

export interface UsageSource {
  runtimes(signal: AbortSignal): Promise<{ name: string; signedIn?: boolean | null }[]>;
  usage(name: string, days: number, signal: AbortSignal): Promise<RuntimeUsage>;
  sessions(signal: AbortSignal): Promise<SessionsReport>;
}

export interface UsageSourceDeps {
  world: { state: { runtimes: Runtime[] | null } };
  fetchRuntimes(signal: AbortSignal): Promise<{ runtimes: Runtime[] }>;
  readUsage: UsageSource["usage"];
  readSessions: UsageSource["sessions"];
}
