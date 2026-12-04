import type { RuntimeUsage } from "../../core/platform/usage-types.d.ts";
import type { Runtime } from "../../core/platform/runtime-response-types.d.ts";

export interface UsagePart {
  name: string;
  usage: RuntimeUsage;
}

export interface UsageState {
  days: number;
  parts: UsagePart[] | null;
  failed: { name: string; message: string }[];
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
}

export interface UsageSourceDeps {
  world: { state: { runtimes: Runtime[] | null } };
  fetchRuntimes(signal: AbortSignal): Promise<{ runtimes: Runtime[] }>;
  readUsage: UsageSource["usage"];
}
