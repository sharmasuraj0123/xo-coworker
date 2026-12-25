// @ts-check

import { esc } from "../../core/platform/index.js";
import { clock, dayOf, elapsed } from "../../core/platform/time.js";
import { count } from "../../core/platform/words.js";
import { modelWord, rtMark } from "../../core/services/runtimes.js";
import { ICON } from "../../core/ui/icons/names.js";
import { chartHtml, fmt } from "../../core/ui/markdown/chart.js";
import { fromFirst, projectOf, shownSessions, sourceName, subagentTokens, tokenParts, trend } from "./sessions.js";
import { huesStyle } from "./hues.js";

/** @import {SessionRow, SessionsReport} from "../../core/platform/sessions-types" @import {SessionsState} from "./types" */

const COLUMNS = 8;

/** @param {string} day an ISO day */
const dayWords = (day) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** @param {number} usd */
const dollars = (usd) => usd.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: usd < 100 ? 2 : 0 });

/** A cost, "+" when part of it wasn't priced, a dash when none was. @param {number | null} cost @param {boolean} known */
const costWords = (cost, known) => (cost === null ? "—" : `${dollars(cost)}${known ? "" : "+"}`);

/** @param {number | null} n */
const tokenWords = (n) => (n === null ? "—" : fmt(n));

/** @param {number} share 0–1 */
const percent = (share) => (share > 0 && share < 0.01 ? "&lt;1%" : `${Math.round(share * 100)}%`);

/** @param {string} label @param {number | string} n @param {string} note */
const tile = (label, n, note) => `<div class="us-tile"><dt>${label}</dt><dd>${n}</dd><dd class="us-note">${note}</dd></div>`;

/** The range's sums, over the rows shown. @param {SessionRow[]} rows @param {number} days */
function sumsHtml(rows, days) {
  const known = rows.filter((s) => s.tokens !== null), tokens = known.reduce((a, s) => a + Number(s.tokens), 0);
  const cached = known.reduce((a, s) => a + (s.cache_read ?? 0), 0);
  const priced = rows.filter((s) => s.cost !== null), cost = priced.reduce((a, s) => a + Number(s.cost), 0);
  const whole = priced.length === rows.length && rows.every((s) => s.cost_known);
  const subagents = rows.reduce((a, s) => a + s.subagents.length, 0), spawning = rows.filter((s) => s.subagents.length).length;
  const perDay = rows.length / days;
  const daily = `${perDay >= 10 ? Math.round(perDay) : perDay.toFixed(1)} a day`;
  return `<dl class="us-board us-tiles us-sums">${tile("Sessions", rows.length, daily)}`
    + tile("Tokens", esc(fmt(tokens)), tokens ? `${percent(cached / tokens)} from cache` : "")
    + (priced.length ? tile("Cost", esc(dollars(cost)), whole ? "estimated" : "where reported") : "")
    + tile("Sub-agents", subagents, spawning ? `in ${count(spawning, "session")}` : "none") + "</dl>";
}

/** @param {{ label: string, n: number, share: number, value: string }} bar */
const barHtml = ({ label, share, value }) => `<li style="--share:${share.toFixed(4)}"><span class="us-bl">${esc(label)}</span>`
  + `<span class="us-bar" aria-hidden="true"></span><span class="us-mt">${esc(value)}</span></li>`;

/** Where its tokens went, its sub-agents and tools. @param {SessionsReport} report @param {SessionRow} s @param {SessionsState} st */
function detailHtml(report, s, st) {
  const parts = tokenParts(s), whole = parts.reduce((a, p) => a + p.n, 0) || 1;
  const tokens = parts.length ? `<section><h4>Tokens</h4><ul class="us-bars">`
    + parts.map((p) => barHtml({ ...p, share: p.n / whole, value: fmt(p.n) })).join("") + "</ul></section>" : "";
  const most = Math.max(1, ...s.tools.map((t) => t.calls));
  const tools = s.tools.map((t) => barHtml({ label: t.name, n: t.calls, share: t.calls / most,
    value: `${fmt(t.calls)}${t.errors ? ` · ${count(t.errors, "error")}` : ""}` }));
  const subs = s.subagents.length ? `<p class="us-note">${count(s.subagents.length, "sub-agent")} · `
    + `${esc(fmt(subagentTokens(s)))} tokens · ${count(s.subagents.reduce((a, x) => a + x.turns, 0), "turn")}</p>` : "";
  const work = subs || tools.length ? `<section><h4>${s.subagents.length ? "Sub-agents and tools" : "Tools"}</h4>${subs}`
    + (tools.length ? `<ul class="us-bars">${tools.join("")}</ul>` : "") + "</section>" : "";
  const where = [`${sourceName(report, s.agent)} session in ${s.project_path || s.project}`, `ran ${elapsed(s.duration_sec)}`,
    count(s.turns, "turn")].join(" · ");
  const copy = st.copied !== s.key ? "Copy session ID" : st.copyRefused ? "Couldn't copy" : "Copied";
  return `<tr class="us-open"><td colspan="${COLUMNS}"><div class="us-detail">${tokens}${work}`
    + `<footer><span>${esc(where)}</span><button type="button" class="btn" data-us-copy="${esc(s.key)}">${ICON.copy}${copy}</button>`
    + "</footer></div></td></tr>";
}

/** @param {SessionsReport} report @param {SessionRow} s @param {SessionsState} st @param {number} now */
function rowHtml(report, s, st, now) {
  const open = st.open === s.key, ms = Date.parse(s.started_at);
  const mark = rtMark(s.agent) ?? "";
  const model = modelWord(s.model) || sourceName(report, s.agent);
  return `<tr class="us-row${open ? " is-open" : ""}" data-us-row="${esc(s.key)}">`
    + `<td><button type="button" class="us-tog" aria-expanded="${open}">${open ? ICON.chevron : ICON.right}`
    + `${esc(`${dayOf(ms, now)} ${clock(ms)}`)}</button></td>`
    + `<td><span class="us-cut" title="${esc(s.project_path || s.project)}">${esc(projectOf(s))}</span></td>`
    + `<td><span class="us-model">${mark}<span class="us-cut">${esc(model)}</span></span></td>`
    + `<td class="us-num us-wide">${esc(elapsed(s.duration_sec))}</td><td class="us-num">${esc(tokenWords(s.tokens))}</td>`
    + `<td class="us-num">${esc(costWords(s.cost, s.cost_known))}</td><td class="us-num us-wide">${s.turns}</td>`
    + `<td class="us-num us-wide">${s.subagents.length}</td></tr>${open ? detailHtml(report, s, st) : ""}`;
}

/** @param {number} days */
const noneWords = (days) => `<b>No sessions in the last ${days} days.</b> They show here once a runtime has worked.`;

/** @param {string} label @param {boolean} [num] @param {boolean} [wide] */
const th = (label, num, wide) => `<th scope="col"${num ? ` class="us-num${wide ? " us-wide" : ""}"` : ""}>${label}</th>`;

/** @param {SessionsReport} report @param {SessionsState} st @param {number} days @param {number} now */
function sessionsTabHtml(report, st, days, now) {
  const rows = shownSessions(report, days, st.query, now), shown = rows.slice(0, st.limit);
  const find = `<div class="us-find"><label class="field"><span class="sr-only">Search sessions</span>`
    + `<input id="us-q" type="search" placeholder="Search by project, runtime or model" autocomplete="off" spellcheck="false"`
    + ` value="${esc(st.query)}"></label><button type="button" class="btn" data-us-csv${rows.length ? "" : ' aria-disabled="true"'}>`
    + `${ICON.download}Export CSV</button></div>`;
  if (!rows.length) {
    const none = st.query.trim() ? `<b>No session matches “${esc(st.query.trim())}”.</b>`
      : noneWords(days);
    return `<div class="us-list">${find}<p class="set-empty" role="status">${none}</p></div>`;
  }
  const more = rows.length > shown.length ? ` <button type="button" class="btn" data-us-more>Show more</button>` : "";
  return `${sumsHtml(rows, days)}<div class="us-list">${find}`
    + `<div class="us-scroll"><table class="us-table"><thead><tr>`
    + `${th("Started")}${th("Project")}${th("Model")}${th("Duration", true, true)}`
    + `${th("Tokens", true)}${th("Cost", true)}${th("Turns", true, true)}${th("Sub-agents", true, true)}</tr></thead>`
    + `<tbody>${shown.map((s) => rowHtml(report, s, st, now)).join("")}</tbody></table></div>`
    + `<p class="set-note" role="status">Showing ${shown.length} of ${rows.length}. Open a row to see where its tokens went.${more}</p>`
    + "</div>";
}

/** @param {SessionsReport} report @param {SessionsState} st @param {number} days @param {number} now */
function trendsTabHtml(report, st, days, now) {
  const whole = trend(report, days, now);
  if (!whole.agents.length) return `<p class="set-empty">${noneWords(days)}</p>`;
  const t = fromFirst(whole);
  const x = { values: t.days.map(dayWords) };
  /** @param {Map<string, number[]>} lines @param {string} title */
  const chart = (lines, title) => `<div class="us-chart" style="${huesStyle(t.agents)}">`
    + (chartHtml(JSON.stringify({ type: "bar", stacked: true, title, x,
    series: t.agents.map((a) => ({ name: sourceName(report, a), values: lines.get(a) ?? t.days.map(() => 0) })) })) || "") + "</div>";
  const views = `<div class="rt-seg" role="radiogroup" aria-label="Show as">${[["chart", "Chart"], ["table", "Table"]].map(([id, label]) =>
    `<button type="button" role="radio" data-us-trend="${id}" aria-checked="${(id === "table") === st.table}">${label}</button>`)
    .join("")}</div>`;
  /** @param {Map<string, number[]>} lines @param {number} i */
  const dayTotal = (lines, i) => [...lines.values()].reduce((a, line) => a + line[i], 0);
  const latest = t.days.map((_, i) => t.days.length - 1 - i);
  const head = `${th("Day")}${th("Sessions", true)}${th("Tokens", true)}${th("Cost", true)}`;
  const table = `<table class="us-table"><thead><tr>${head}</tr></thead>`
    + `<tbody>${latest.map((i) => `<tr><td>${esc(dayWords(t.days[i]))}</td><td class="us-num">${dayTotal(t.sessions, i)}</td>`
      + `<td class="us-num">${esc(fmt(dayTotal(t.tokens, i)))}</td><td class="us-num">${esc(costWords(t.cost[i], !t.costPartial[i]))}</td>`
      + "</tr>").join("")}</tbody></table>`;
  const from = whole.first > whole.days[0] ? `Records start on ${esc(dayWords(whole.first))}.` : `The last ${days} days.`;
  return `<div class="us-list"><div class="us-trend-head"><p class="set-note">${from}</p>${views}</div>`
    + (st.table ? `<div class="us-scroll">${table}</div>`
      : `<div class="us-board">${chart(t.tokens, "Tokens each day, cache included")}${chart(t.sessions, "Sessions each day")}</div>`)
    + "</div>";
}

/** The Sessions or Trends tab. @param {"sessions" | "trends"} tab @param {SessionsState} st @param {number} days @param {number} now */
export function sessionsHtml(tab, st, days, now) {
  if (st.error) {
    return `<p class="set-err" role="alert">Couldn't read the sessions. ${esc(st.error)} `
      + `<button type="button" class="btn" data-us-reread>${ICON.retry}Try again</button></p>`;
  }
  if (!st.report) return `<p class="set-note" role="status"><i class="spin" aria-hidden="true"></i> Reading the sessions…</p>`;
  return tab === "sessions" ? sessionsTabHtml(st.report, st, days, now) : trendsTabHtml(st.report, st, days, now);
}
