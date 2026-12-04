// @ts-check

import { isResponseObject } from "./http.js";
import { requestChecked } from "./response.js";

/** @typedef {{ space_branch: string, coworker_branch: string }} UpdateBranches */

/** @typedef {{ branch: string | null, commit: string | null }} InstalledVersion */

/** @typedef {{ branch: string, installed: InstalledVersion, latest: string | null, branches: string[] }} RepoUpdate */

/** @typedef {{ space: RepoUpdate, coworker: RepoUpdate, update_available: boolean, running: boolean }} UpdateStatus */

/** @typedef {typeof phases[number]} UpdatePhase */

/** @typedef {{ run_id: string, phase: UpdatePhase, message: string, at: string | null }} UpdateRun */

const phases = /** @type {const} */ (["starting", "prepare", "backend", "frontend", "ok", "failed"]);

const base = "/coworker/updates";
/** @param {unknown} value @returns {value is string} */
const text = (value) => typeof value === "string";
/** @param {unknown} value */
const textOrNull = (value) => value === null || text(value);

/** @param {unknown} v @returns {v is RepoUpdate} */
const isRepo = (v) => isResponseObject(v) && text(v.branch) && isResponseObject(v.installed)
  && textOrNull(v.installed.branch) && textOrNull(v.installed.commit) && textOrNull(v.latest)
  && typeof v.update_available === "boolean" && Array.isArray(v.branches) && v.branches.every(text);
/** @param {unknown} v @returns {v is UpdateStatus} */
const isStatus = (v) => isResponseObject(v) && isRepo(v.space) && isRepo(v.coworker)
  && typeof v.running === "boolean" && typeof v.update_available === "boolean";
/** @param {unknown} v @returns {v is { run_id: string }} */
const isReceipt = (v) => isResponseObject(v) && text(v.run_id) && v.run_id.length > 0;
/** @param {unknown} v @returns {v is UpdateRun} */
const isRun = (v) => isResponseObject(v) && text(v.phase)
  && phases.some((phase) => phase === v.phase) && text(v.message) && textOrNull(v.at) && isReceipt(v);

export const coworkerUpdatesApi = {
  /** @param {UpdateBranches} query @param {AbortSignal} [signal] */
  status: (query, signal) => requestChecked(base + "/status", isStatus, { query, signal }),
  /** @param {UpdateBranches} body @param {AbortSignal} [signal] */
  apply: (body, signal) => requestChecked(base + "/apply", isReceipt, { method: "POST", body, signal }),
  /** @param {AbortSignal} [signal] */
  latest: (signal) => requestChecked(base + "/runs/latest", isRun, { signal, timeout: 2000 }),
};
