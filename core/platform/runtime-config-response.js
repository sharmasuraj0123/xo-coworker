// @ts-check

import { isResponseObject } from "./http.js";
import { requestChecked } from "./response.js";

/** @import * as Config from "./runtime-config-types.d.ts" */

/** @param {unknown} v @returns {v is Config.Roots} */
const isRoots = (v) => isResponseObject(v) && typeof v.xo_projects_root === "string" && typeof v.quirq_state_root === "string";

/** @param {unknown} v @returns {v is Config.RootSettings} */
const isRootSettings = (v) => isResponseObject(v) && isRoots(v.applied) && isRoots(v.configured)
  && typeof v.change_required === "boolean" && typeof v.apply_command === "string";

/** @param {unknown} v @returns {v is Config.RuntimeSettings} */
const isSettings = (v) => isResponseObject(v) && typeof v.agent_name === "string" && typeof v.watcher_enabled === "boolean"
  && typeof v.watcher_interval_seconds === "number" && (v.watcher_source_mode === "active" || v.watcher_source_mode === "all");

/** @param {unknown} v @returns {v is Config.PathStatus} */
const isPath = (v) => isResponseObject(v) && typeof v.container_path === "string" && typeof v.host_path === "string"
  && typeof v.exists === "boolean";

/** @param {unknown} v @returns {v is Config.RuntimeSource} */
const isSource = (v) => isResponseObject(v) && typeof v.name === "string" && typeof v.active === "boolean"
  && typeof v.watched === "boolean" && isPath(v.home) && Number.isInteger(v.session_files);

/** @param {unknown} v @returns {v is Config.RuntimeConfig} */
const isConfig = (v) => isResponseObject(v) && isSettings(v.configured) && isSettings(v.applied)
  && typeof v.restart_required === "boolean" && Array.isArray(v.restart_reasons) && v.restart_reasons.every((r) => typeof r === "string")
  && typeof v.restart_mode === "string" && typeof v.managed_container === "boolean" && isRootSettings(v.roots)
  && Array.isArray(v.agents) && v.agents.every(isSource);

/** @param {unknown} v @returns {v is Config.RuntimeConfigSaved} */
const isSaved = (v) => isResponseObject(v) && v.ok === true && isConfig(v.status);

export const runtimeConfigApi = {
  /** @param {AbortSignal} [signal] */
  read: (signal) => requestChecked("/runtime-config", isConfig, { signal }),
  /** Saves how activity is collected, used from the next start. @param {Config.RuntimeSettings} settings @param {AbortSignal} [signal] */
  save: (settings, signal) => requestChecked("/runtime-config", isSaved, { method: "PUT", body: settings, signal }),
  /** Saves the folders; the server moves to them when it next starts. @param {Config.Roots} roots @param {AbortSignal} [signal] */
  saveRoots: (roots, signal) => requestChecked("/runtime-config/roots", isSaved, { method: "PUT", body: roots, signal }),
};
