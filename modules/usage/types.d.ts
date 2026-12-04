import type { RuntimeUsage } from "../../core/platform/usage-types.d.ts";
import type { Runtime } from "../../core/platform/runtime-response-types.d.ts";

export interface UsagePart {
  name: string;
  usage: RuntimeUsage;
}

export interface UsageState {
  days: number;
  /** The days the numbers on screen cover: the last period read, until a new one lands. */
  shown: number;
  /** A new read is under way while the last board stays on screen. */
  refreshing: boolean;
  codexRetrying?: boolean;
  parts: UsagePart[] | null;
  failed: { name: string; message: string; action?: "install" | "retry" }[];
  signInNotes: { name: string; signedIn: false | null }[];
  waiting: string[];
  stale: string[];
}

export interface UsageHost {
  paint(id: string, html: string): void;
}

export interface UsageSource {
  runtimes(signal: AbortSignal): Promise<{ name: string; signedIn?: boolean | null; installed?: boolean }[]>;
  usage(name: string, days: number, signal: AbortSignal): Promise<RuntimeUsage>;
}

export interface UsageSourceDeps {
  world: { state: { runtimes: Runtime[] | null } };
  fetchRuntimes(signal: AbortSignal): Promise<{ runtimes: Runtime[] }>;
  readUsage: UsageSource["usage"];
}
