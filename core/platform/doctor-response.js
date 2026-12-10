// @ts-check

import { isResponseObject } from "./http.js";
import { requestChecked } from "./response.js";
import { optionalText } from "./response-fields.js";

/** @typedef {typeof levels[number]} DoctorLevel */

/** @typedef {{ title?: string, consequence?: string, action?: { kind: string } }} FindingWords */

/** @typedef {{ id: string, level: DoctorLevel, subject: string, observed: string } & FindingWords} DoctorFinding */

/** @typedef {{ id: string, level: DoctorLevel, findings: DoctorFinding[], error?: string }} DoctorCheck */

/** @typedef {{ checked_at: string, level: DoctorLevel, checks: DoctorCheck[], coverage?: { complete: boolean } }} DoctorReport */

/** @typedef {{ moved: true, key: string, to: string }} MovedAside */

const levels = /** @type {const} */ (["OK", "WARN", "FAIL", "ERROR"]);

/** The one action a finding can offer: moving a runtime data folder no project uses into quarantine. */
export const MOVE_ASIDE = "move_runtime_leftover_aside";

/** @param {unknown} v */
const isLevel = (v) => levels.some((level) => level === v);
/** @param {unknown} v @returns {v is DoctorFinding} */
const isFinding = (v) => isResponseObject(v) && typeof v.id === "string" && isLevel(v.level)
  && typeof v.subject === "string" && typeof v.observed === "string" && optionalText(v.title) && optionalText(v.consequence)
  && (v.action === undefined || (isResponseObject(v.action) && typeof v.action.kind === "string"));
/** @param {unknown} v @returns {v is DoctorCheck} */
const isCheck = (v) => isResponseObject(v) && typeof v.id === "string" && isLevel(v.level)
  && Array.isArray(v.findings) && v.findings.every(isFinding) && optionalText(v.error);
/** @param {unknown} v @returns {v is DoctorReport} */
const isReport = (v) => isResponseObject(v) && typeof v.checked_at === "string" && isLevel(v.level)
  && Array.isArray(v.checks) && v.checks.every(isCheck)
  && (v.coverage === undefined || (isResponseObject(v.coverage) && typeof v.coverage.complete === "boolean"));
/** @param {unknown} v @returns {v is MovedAside} */
const isMoved = (v) => isResponseObject(v) && v.moved === true && typeof v.key === "string" && typeof v.to === "string";

export const doctorApi = {
  /** Waits past the 60 s after which xo-space answers 503 itself. @param {AbortSignal} [signal] */
  report: (signal) => requestChecked("/doctor", isReport, { signal, timeout: 65000 }),
  /** @param {string} key @param {AbortSignal} [signal] */
  moveAside: (key, signal) => requestChecked(`/doctor/runtime-leftovers/${encodeURIComponent(key)}/move-aside`, isMoved,
    { method: "POST", body: {}, signal }),
};
