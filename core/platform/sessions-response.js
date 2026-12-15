// @ts-check

import { isResponseObject, requestJson } from "./http.js";
import { checkedResponse } from "./response.js";

/** @import {SessionDay, SessionDayModel, SessionRow, SessionSource, SessionSubagent, SessionTool} from "./sessions-types" */

/** @param {unknown} v */
const count = (v) => typeof v === "number" && Number.isFinite(v) && v >= 0;
/** @param {unknown} v */
const countOrNull = (v) => v === null || count(v);
/** @param {unknown} v */
const text = (v) => typeof v === "string";

/** @param {unknown} v @returns {v is SessionTool} */
const isTool = (v) => isResponseObject(v) && text(v.name) && count(v.calls) && count(v.errors);

/** @param {unknown} v @returns {v is SessionSubagent} */
const isSubagent = (v) => isResponseObject(v) && text(v.id) && count(v.tokens) && count(v.turns)
  && countOrNull(v.cost) && typeof v.cost_known === "boolean";

/** @param {unknown} v @returns {v is SessionRow} */
function isSession(v) {
  if (!isResponseObject(v) || ![v.id, v.key, v.agent, v.project, v.project_path, v.started_at, v.model].every(text)) return false;
  if (![v.duration_sec, v.turns].every(count) || typeof v.cost_known !== "boolean") return false;
  if (![v.tokens, v.fresh, v.output, v.cache_read, v.cache_write, v.cost].every(countOrNull)) return false;
  if (!Array.isArray(v.tools) || !Array.isArray(v.subagents)) return false;
  // a tool or sub-agent this view can't read costs only itself
  v.tools = v.tools.filter(isTool);
  v.subagents = v.subagents.filter(isSubagent);
  return true;
}

/** @param {unknown} v @returns {v is SessionDayModel} */
const isDayModel = (v) => isResponseObject(v) && text(v.day) && text(v.agent) && count(v.tokens) && countOrNull(v.cost);

/** @param {unknown} v @returns {v is SessionDay} */
const isDay = (v) => isResponseObject(v) && text(v.day) && text(v.agent) && text(v.session_key) && count(v.tokens);

/** @param {unknown} v @returns {v is SessionSource} */
const isSource = (v) => isResponseObject(v) && text(v.id) && text(v.label);

/** @param {unknown} v @returns {v is Record<string, unknown> & { sessions: unknown[] }} */
const isReport = (v) => isResponseObject(v) && Array.isArray(v.sessions);

/** @template T @param {unknown} rows @param {(v: unknown) => v is T} check @returns {T[]} */
const readable = (rows, check) => (Array.isArray(rows) ? rows.filter(check) : []);

/** A row it can't read costs only itself. @param {unknown} value @returns {import("./sessions-types").SessionsReport} */
function readReport(value) {
  const report = checkedResponse(value, isReport, "GET /xo/sessions.json");
  const meta = isResponseObject(report.meta) ? report.meta : {};
  return {
    sources: readable(meta.sources, isSource).map(({ id, label }) => ({ id, label })),
    sessions: readable(report.sessions, isSession),
    daily_models: readable(report.daily_models, isDayModel),
    daily_sessions: readable(report.daily_sessions, isDay),
  };
}

export const sessionsApi = {
  /** Every runtime's sessions and day totals, as xo-space last built them. @param {AbortSignal} [signal] */
  report: async (signal) => {
    const value = await requestJson("/xo/sessions.json", { signal });
    signal?.throwIfAborted();
    return readReport(value);
  },
};
