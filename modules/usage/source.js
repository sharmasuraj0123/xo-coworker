// @ts-check

import { isInstalled } from "../../core/services/runtimes.js";

/** @import {Runtime} from "../../core/platform/runtime-response-types" @import {UsageSource, UsageSourceDeps} from "./types" */

/** @param {Runtime[]} runtimes */
const installed = (runtimes) => runtimes
  .filter((rt) => isInstalled(rt) && rt.lifecycle?.installed !== false)
  .map(({ name, lifecycle, health }) => ({ name, signedIn: lifecycle ? lifecycle.signed_in : health?.logged_in }));

/** The app's own runtimes list, read here only before the app has it. @param {UsageSourceDeps} deps @returns {UsageSource} */
export function createUsageSource({ world, fetchRuntimes, readUsage, readSessions }) {
  return {
    runtimes: async (signal) => installed(world.state.runtimes ?? (await fetchRuntimes(signal)).runtimes),
    usage: readUsage,
    sessions: readSessions,
  };
}
