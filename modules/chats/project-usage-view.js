// @ts-check
import { esc } from "../../core/platform/index.js";
import { DAY_MS } from "../../core/platform/time.js";
import { rtName } from "../../core/services/runtimes.js";
import { chartHtml, fmt } from "../../core/ui/markdown/chart.js";

/** @typedef {import("../../core/platform/project-usage-types").ProjectUsage} Usage */

/** @param {number} days */
function periods(days) {
  return `<div class="rt-seg" role="radiogroup" aria-label="Usage period">${[7, 30, 90].map((n) =>
    `<button type="button" role="radio" aria-checked="${n === days}" data-ps-days="${n}">${n} days</button>`).join("")}</div>`;
}
/** @param {Usage} data @param {number} days */
function graph(data, days) {
  const today = new Date();
  const end = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const dates = Array.from({ length: days }, (_, i) => new Date(end - (days - i - 1) * DAY_MS).toISOString().slice(0, 10));
  const values = new Map(data.dailyBreakdown.map((d) => [d.date, d.tokens]));
  const spec = { type: "bar", title: "Tokens each day · UTC", x: { values: dates.map((date) =>
    new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })) },
  series: [{ name: "Recorded tokens", values: dates.map((date) => values.get(date) || 0) }] };
  return `<div class="pu-chart">${chartHtml(JSON.stringify(spec)) || ""}</div>`;
}
/** @param {Usage} data */
function runtimes(data) {
  /** @type {Map<string, number>} */
  const groups = new Map();
  for (const row of data.sessions) {
    const name = row.sessionId.includes(":") ? row.sessionId.split(":")[0] : "Other";
    groups.set(name, (groups.get(name) || 0) + row.totalTokens);
  }
  return `<dl class="pu-runtimes">${[...groups].sort((a, b) => b[1] - a[1]).filter(([, n]) => n > 0).map(([name, n]) => {
    const share = n / data.totalTokens;
    return `<div><dt>${esc(rtName(name))}</dt><dd>${esc(fmt(n))}</dd>`
      + `<dd class="pu-muted">${share < .01 ? "&lt;1" : Math.round(share * 100)}%</dd></div>`;
  }).join("")}</dl>`;
}
/** @param {{data: Usage | null, days: number, loading: boolean, failed: boolean}} state */
export function projectUsageHtml({ data, days, loading, failed }) {
  const head = `<div class="pu-head"><h2 id="ps-title" tabindex="-1">Usage</h2>${periods(days)}</div>`;
  const retry = `<button type="button" class="btn" data-ps-usage-retry>Try again</button>`;
  if (!data) return `<section class="pu">${head}<p role="status" class="pu-muted">`
    + `${failed ? "Project usage is unavailable." : "Reading project usage…"}</p>${failed ? retry : ""}</section>`;
  const status = failed ? `<p role="status" class="pu-muted">Couldn't refresh. The last reading is shown.</p>${retry}`
    : loading ? `<p role="status" class="pu-muted">Refreshing…</p>` : "";
  if (!data.totalTokens) return `<section class="pu">${head}${status}`
    + `<p class="pu-muted">No recorded usage in the last ${days} days.</p></section>`;
  const split = [["Input", data.input], ["Output", data.output], ["Cache write", data.cacheWrite], ["Cache read", data.cacheRead]];
  return `<section class="pu">${head}${status}<div class="pu-total"><span><b>${esc(fmt(data.totalTokens))}</b>`
    + ` <span class="pu-muted">tokens</span></span>`
    + `<span class="pu-muted">${data.sessionCount} recorded ${data.sessionCount === 1 ? "session" : "sessions"}</span></div>`
    + `<dl class="pu-split">${split.map(([label, n]) => `<div><dt>${label}</dt><dd>${esc(fmt(Number(n)))}</dd></div>`).join("")}</dl>`
    + graph(data, days) + runtimes(data)
    + `<p class="pu-muted">Includes repeated cache reads. Ongoing work may not be included yet.</p></section>`;
}
