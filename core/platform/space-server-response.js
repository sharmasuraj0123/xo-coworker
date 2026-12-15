// @ts-check

import { isResponseObject } from "./http.js";
import { requestChecked } from "./response.js";

/** @typedef {{ status: string, instance_id: string, restart_mode: string }} ServerStatus */

/** @typedef {{ restarting: true, instance_id: string }} RestartReceipt */

/** @param {unknown} v @returns {v is ServerStatus} */
const isStatus = (v) => isResponseObject(v) && typeof v.status === "string"
  && typeof v.instance_id === "string" && typeof v.restart_mode === "string";
/** @param {unknown} v @returns {v is RestartReceipt} */
const isReceipt = (v) => isResponseObject(v) && v.restarting === true && typeof v.instance_id === "string";

/** When the server started, in epoch ms, or null: its instance id is the clock in nanoseconds as it starts. @param {ServerStatus} status */
export function startedAt(status) {
  return /^\d{16,20}$/.test(status.instance_id) ? Math.floor(Number(status.instance_id) / 1e6) : null;
}

export const spaceServerApi = {
  /** @param {AbortSignal} [signal] @param {number} [timeout] */
  status: (signal, timeout) => requestChecked("/space/server/status", isStatus, { signal, timeout }),
  /** @param {AbortSignal} [signal] */
  restart: (signal) => requestChecked("/runtime-config/restart", isReceipt, { method: "POST", signal }),
};
