// @ts-check

import { isInstalled } from "../../core/services/runtimes.js";

/** @import {Runtime} from "../../core/platform/runtime-response-types" @import {UsageSource, UsageSourceDeps} from "./types" */

/** @param {Runtime[]} runtimes @returns {Awaited<ReturnType<UsageSource["runtimes"]>>} */
const installed = (runtimes) => runtimes.flatMap((rt) => {
  const { name, lifecycle, health } = rt;
  if (isInstalled(rt) && lifecycle?.installed !== false) return [{ name, signedIn: lifecycle ? lifecycle.signed_in : health?.logged_in }];
  return name === "codex" ? [{ name, signedIn: undefined, installed: false }] : [];
});

/** The app's own runtimes list, read here only before the app has it. @param {UsageSourceDeps} deps @returns {UsageSource} */
export function createUsageSource({ world, fetchRuntimes, readUsage }) {
  return {
    runtimes: async (signal) => installed(world.state.runtimes ?? (await fetchRuntimes(signal)).runtimes),
    usage: readUsage,
  };
}
