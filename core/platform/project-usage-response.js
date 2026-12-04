// @ts-check
import { isResponseObject } from "./http.js";
import { requestChecked } from "./response.js";

/** @param {unknown} n */
const count = (n) => typeof n === "number" && Number.isFinite(n) && n >= 0;
/** @param {unknown} row */
const day = (row) => isResponseObject(row) && typeof row.date === "string"
  && /^\d{4}-\d{2}-\d{2}$/.test(row.date) && Number.isFinite(Date.parse(`${row.date}T00:00:00Z`)) && count(row.tokens);
/** @param {unknown} row */
const session = (row) => isResponseObject(row) && typeof row.sessionId === "string" && count(row.totalTokens);
/** @param {unknown} value @returns {value is import("./project-usage-types").ProjectUsage} */
function summary(value) {
  return isResponseObject(value) && [value.input, value.output, value.cacheRead, value.cacheWrite,
    value.totalTokens, value.sessionCount].every(count)
    && Array.isArray(value.dailyBreakdown) && value.dailyBreakdown.every(day)
    && Array.isArray(value.sessions) && value.sessions.every(session);
}

/** @param {string} project @param {number} days @param {AbortSignal} [signal] */
export const projectUsage = (project, days, signal) => requestChecked(
  `/xo-projects/${encodeURIComponent(project)}/usage/summary`, summary, { query: { days }, signal });
