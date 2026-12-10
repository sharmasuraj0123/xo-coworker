// @ts-check

import { DAY_MS } from "../../core/platform/time.js";
import { modelWord, rtName } from "../../core/services/runtimes.js";

/** @import {SessionRow, SessionsReport} from "../../core/platform/sessions-types" @import {TokenPart, Trend} from "./types" */

/** @param {number} ms */
const dayKey = (ms) => new Date(ms).toISOString().slice(0, 10);

/** @param {Map<string, number[]>} lines @param {string} agent @param {number} length */
function lineOf(lines, agent, length) {
  let line = lines.get(agent);
  if (!line) lines.set(agent, line = Array.from({ length }, () => 0));
  return line;
}

/** The days in range, oldest first; xo-space keys its day totals by UTC day. @param {number} days @param {number} now */
const rangeDays = (days, now) => Array.from({ length: days }, (_, i) => dayKey(now - (days - 1 - i) * DAY_MS));

/** A runtime's name as the report gives it, else as XO says it. @param {SessionsReport} report @param {string} id */
export const sourceName = (report, id) => report.sources.find((s) => s.id === id)?.label || rtName(id);

/** The project a session worked for: a thread's worktree (…/.xo/worktrees/…) is its project's folder. @param {SessionRow} s */
export function projectOf(s) {
  const worktree = /([^/]+)\/\.xo\/worktrees\/[^/]+\/?$/.exec(s.project_path || "");
  return worktree ? worktree[1] : s.project;
}

/** Newest first. @param {SessionsReport} report @param {number} days @param {string} query every word must match @param {number} now */
export function shownSessions(report, days, query, now) {
  const from = rangeDays(days, now)[0];
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return report.sessions.filter((s) => s.started_at.slice(0, 10) >= from).filter((s) => {
    if (!words.length) return true;
    const text = [projectOf(s), s.project, s.project_path, s.agent, sourceName(report, s.agent), s.model, modelWord(s.model), s.id]
      .join(" ").toLowerCase();
    return words.every((w) => text.includes(w));
  }).sort((a, b) => (a.started_at < b.started_at ? 1 : a.started_at > b.started_at ? -1 : 0));
}

/** Where a session's tokens went, most first; none when its runtime doesn't split them. @param {SessionRow} s @returns {TokenPart[]} */
export function tokenParts(s) {
  /** @type {[string, number | null][]} */
  const parts = [["Input", s.fresh], ["Output", s.output], ["Cache read", s.cache_read], ["Cache write", s.cache_write]];
  return parts.filter(([, n]) => n).map(([label, n]) => ({ label, n: Number(n) })).sort((a, b) => b.n - a.n);
}

/** @param {SessionRow} s */
export const subagentTokens = (s) => s.subagents.reduce((sum, a) => sum + a.tokens, 0);

/** @param {unknown} v */
function csvCell(v) {
  let str = v == null ? "" : String(v);
  // a spreadsheet would run a cell starting with these as a formula
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(str)) str = `'${str}`;
  return /[",\r\n]/.test(str) ? `"${str.replaceAll('"', '""')}"` : str;
}

const CSV_HEAD = ["started_at", "runtime", "project", "project_path", "model", "duration_sec", "turns", "tokens", "input", "output",
  "cache_read", "cache_write", "cost_usd", "cost_known", "subagents", "session_id"];

/** The rows as CSV, every column; an unknown figure is left empty. @param {SessionsReport} report @param {SessionRow[]} rows */
export function sessionsCsv(report, rows) {
  const lines = rows.map((s) => [s.started_at, sourceName(report, s.agent), s.project, s.project_path, s.model, s.duration_sec, s.turns,
    s.tokens, s.fresh, s.output, s.cache_read, s.cache_write, s.cost, s.cost_known, s.subagents.length, s.id]);
  return [CSV_HEAD, ...lines].map((cells) => cells.map(csvCell).join(",")).join("\r\n");
}

/** The days worth drawing: from the first record (a week at least), not a range of empty days before it. @param {Trend} t */
export function fromFirst(t) {
  const at = t.first ? t.days.indexOf(t.first) : 0, start = Math.max(0, Math.min(at, t.days.length - 7));
  /** @param {Map<string, number[]>} lines */
  const cut = (lines) => new Map([...lines].map(([agent, line]) => [agent, line.slice(start)]));
  return { ...t, days: t.days.slice(start), tokens: cut(t.tokens), sessions: cut(t.sessions), cost: t.cost.slice(start),
    costPartial: t.costPartial.slice(start) };
}

/** Per day and runtime. @param {SessionsReport} report @param {number} days @param {number} now @returns {Trend} */
export function trend(report, days, now) {
  const keys = rangeDays(days, now), at = new Map(keys.map((d, i) => [d, i]));
  /** @type {Map<string, number[]>} */
  const tokens = new Map();
  /** @type {Map<string, number[]>} */
  const sessions = new Map();
  /** @type {(number | null)[]} */
  const cost = keys.map(() => null);
  const costPartial = keys.map(() => false);
  let first = "";
  for (const row of report.daily_models) {
    const i = at.get(row.day);
    if (i === undefined) continue;
    if (!first || row.day < first) first = row.day;
    lineOf(tokens, row.agent, days)[i] += row.tokens;
    if (row.cost !== null) cost[i] = (cost[i] ?? 0) + row.cost;
    else if (row.tokens) costPartial[i] = true;
  }
  const seen = new Set();
  for (const row of report.daily_sessions) {
    const i = at.get(row.day), key = `${row.day} ${row.session_key}`;
    if (i === undefined || seen.has(key)) continue;
    seen.add(key);
    lineOf(sessions, row.agent, days)[i] += 1;
  }
  /** @param {string} agent */
  const sum = (agent) => (tokens.get(agent) ?? []).reduce((a, n) => a + n, 0);
  const agents = [...new Set([...tokens.keys(), ...sessions.keys()])].sort((a, b) => sum(b) - sum(a));
  return { days: keys, agents, tokens, sessions, cost, costPartial, first };
}
