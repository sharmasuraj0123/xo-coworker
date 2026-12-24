// @ts-check
import { esc } from "../../core/platform/index.js";
import { DAY_MS } from "../../core/platform/time.js";
import { rtHue, rtMark, rtName } from "../../core/services/runtimes.js";
import { ICON } from "../../core/ui/icons/names.js";
import { chartHtml, fmt } from "../../core/ui/markdown/chart.js";
import { head } from "./project-settings-view.js";

/** @typedef {import("../../core/platform/project-usage-types").ProjectUsage} Usage */

/** @param {number} days */
function periods(days) {
  return `<div class="rt-seg" role="radiogroup" aria-label="Usage period">${[7, 30, 90].map((n) =>
    `<button type="button" role="radio" aria-checked="${n === days}" data-ps-days="${n}">${n} days</button>`).join("")}</div>`;
}
/** Each day from the first one with tokens, a week at least. @param {Usage} data @param {number} days */
function graph(data, days) {
  const today = new Date();
  const end = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const values = new Map(data.dailyBreakdown.map((d) => [d.date, d.tokens]));
  const all = Array.from({ length: days }, (_, i) => new Date(end - (days - i - 1) * DAY_MS).toISOString().slice(0, 10));
  const first = all.findIndex((date) => (values.get(date) || 0) > 0);
  const dates = all.slice(Math.max(0, Math.min(first, all.length - 7)));
  const spec = { type: "bar", title: "Tokens each day · UTC", x: { values: dates.map((date) =>
    new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })) },
  series: [{ name: "Recorded tokens", values: dates.map((date) => values.get(date) || 0) }] };
  return `<div class="pu-chart">${chartHtml(JSON.stringify(spec)) || ""}</div>`;
}
/** @param {number} share 0–1 */
const percent = (share) => (share > 0 && share < 0.01 ? "&lt;1%" : `${Math.round(share * 100)}%`);

/** Each runtime's tokens, most first, a bar in its own colour. @param {Usage} data */
function runtimes(data) {
  /** @type {Map<string, number>} */
  const groups = new Map();
  for (const row of data.sessions) {
    const name = row.sessionId.includes(":") ? row.sessionId.split(":")[0] : "";
    groups.set(name, (groups.get(name) || 0) + row.totalTokens);
  }
  const rows = [...groups].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  if (!rows.length) return "";
  const most = rows[0][1];
  return `<section class="set-sec"><h3>Runtimes</h3><ul class="pu-runtimes">${rows.map(([name, n]) =>
    `<li style="--c:${name ? rtHue(name) : "var(--ink-4)"};--share:${(n / most).toFixed(4)}">`
    + `<span class="pu-rn">${name ? rtMark(name, { withName: true }) ?? esc(rtName(name)) : "Other"}</span>`
    + `<span class="pu-bar" aria-hidden="true"></span><span class="pu-n">${esc(fmt(n))}</span>`
    + `<span class="pu-n pu-muted">${percent(n / data.totalTokens)}</span></li>`).join("")}</ul></section>`;
}

const INTRO = "What this project's threads used, read from each runtime's own records.";

/** @param {{data: Usage | null, days: number, loading: boolean, failed: boolean}} state */
export function projectUsageHtml({ data, days, loading, failed }) {
  const retry = ` <button type="button" class="btn" data-ps-usage-retry>${ICON.retry}Try again</button>`;
  /** @param {string} note */
  const top = (note) => `<section class="pu">${head("Usage", INTRO)}<div class="pu-top"><div class="pu-note">${note}</div>`
    + `${periods(days)}</div>`;
  if (!data) {
    return top(`<p role="status" class="pu-muted">${failed ? "Project usage is unavailable." : "Reading project usage…"}</p>`
      + (failed ? retry : "")) + "</section>";
  }
  const status = failed ? `<p role="status" class="pu-muted">Couldn't refresh. The last reading is shown.${retry}</p>`
    : loading ? `<p role="status" class="pu-muted">Refreshing…</p>` : "";
  if (!data.totalTokens) return `${top(status)}<p class="set-empty"><b>No recorded usage in the last ${days} days.</b> `
    + "Tokens show here once a thread in this project has worked.</p></section>";
  const split = [["Input", data.input], ["Output", data.output], ["Cache write", data.cacheWrite], ["Cache read", data.cacheRead]];
  const sessions = `${data.sessionCount} recorded ${data.sessionCount === 1 ? "session" : "sessions"}`;
  return `${top(status)}<div class="pu-board"${loading ? ' aria-busy="true"' : ""}>`
    + `<div class="pu-hero"><b class="pu-total">${esc(fmt(data.totalTokens))}</b>`
    + `<span class="pu-muted">tokens in ${days} days · ${sessions}</span></div>`
    + `<dl class="pu-split">${split.map(([label, n]) => `<div><dt>${label}</dt><dd>${esc(fmt(Number(n)))}</dd>`
      + `<dd class="pu-muted">${percent(Number(n) / data.totalTokens)}</dd></div>`).join("")}</dl>`
    + `${graph(data, days)}</div>${runtimes(data)}`
    + `<p class="set-note">Includes repeated cache reads. Ongoing work may not be included yet.</p></section>`;
}
