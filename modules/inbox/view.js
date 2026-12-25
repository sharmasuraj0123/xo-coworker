// @ts-check

// The Inbox list's markup, under the decisions: its label and actions, Open and Done, the source filter, and the two groups of rows.

import { esc } from "../../core/platform/util.js";
import { DAY_MS, clock, formatDate } from "../../core/platform/time.js";
import { count } from "../../core/platform/words.js";
import { xi } from "../../core/ui/icons/icon.js";
import { grouped, sourceCounts } from "./model.js";

/** @import { Action, Entry, PageState } from "./types" */


const FILTERS = /** @type {const} */ ([
  ["all", "All"], ["sharing", "Sharing"], ["github", "GitHub"], ["apps", "Apps"], ["automations", "Automations"],
]);

/** Today by the clock, this week by the day, before that by the date. @param {number} ms @param {number} now */
function whenOf(ms, now) {
  if (!Number.isFinite(ms)) return "";
  if (new Date(ms).toDateString() === new Date(now).toDateString()) return clock(ms);
  return now - ms < 6 * DAY_MS ? formatDate(ms, "weekday") : formatDate(ms, "monthDay");
}

/** @type {Record<string, string>} */
const ICON_OF = { apply: "check", add: "plus", check: "sync", thread: "thread" };

/** @param {string} words @param {string} what @param {boolean} wait @param {string} [cls] */
const button = (words, what, wait, cls = "") =>
  `<button type="button" class="btn${cls}" data-ib="${what}"${wait ? ' aria-busy="true" disabled' : ""}>` +
  `${ICON_OF[what] ? xi(ICON_OF[what]) : ""}${esc(words)}</button>`;

/** @param {Action} a @param {boolean} wait */
function actionHtml(a, wait) {
  switch (a.kind) {
    case "apply": return button("Apply", "apply", wait, " btn-pri");
    case "add": return button("Add to this Space", "add", wait);
    case "check": return button("Check again", "check", wait);
    case "thread": return button("Start a thread", "thread", wait);
    case "reconnect": return `<button type="button" class="btn" data-set-open="accounts">${xi("plug")}Reconnect</button>`;
    case "open": return `<a class="btn" href="${esc(a.url)}" target="_blank" rel="noopener noreferrer">Open${xi("external-link")}</a>`;
  }
}

/** @param {Entry} e @param {PageState} s */
function rowHtml(e, s) {
  const wait = s.busy.has(e.id) || s.busy.has("all");
  const tick = `<button type="button" class="ib-x" data-ib="done" aria-label="Done: ${esc(e.title)}" title="Done"` +
    `${wait ? " disabled" : ""}>${xi("check")}</button>`;
  const end = s.view === "done" ? button("Remove", "remove", wait) : e.stored ? tick : "";
  const meta = [...e.detail, e.quote].filter(Boolean);
  return `<li class="ib-row" data-ib-id="${esc(e.id)}"><span class="ib-tile" aria-hidden="true">${xi(e.icon)}</span>` +
    `<span class="ib-n">${e.url ? `<a class="ib-ttl" href="${esc(e.url)}" target="_blank" rel="noopener noreferrer"`
      + ` title="${esc(e.title)}">${esc(e.title)}</a>` : `<b class="ib-ttl">${esc(e.title)}</b>`}` +
    (meta.length ? `<small>${meta.map((d) => `<span>${esc(d)}</span>`).join("")}</small>` : "") + `</span>` +
    `<span class="ib-t">${esc(whenOf(e.at, s.now))}</span>` +
    `<span class="ib-a">${s.view === "open" && e.action ? actionHtml(e.action, wait) : ""}</span><span class="ib-e">${end}</span></li>`;
}

/** @param {string} title @param {string} note @param {Entry[]} rows @param {PageState} s */
const groupHtml = (title, note, rows, s) => rows.length
  ? `<h2 class="ib-group">${esc(title)}<span>${esc(note)}</span></h2>` +
    `<ul class="ib-list">${rows.map((e) => rowHtml(e, s)).join("")}</ul>` : "";

/** @param {PageState} s */
function emptyHtml(s) {
  const [title, words] = s.view === "done"
    ? ["Nothing done yet", "What you mark done stays here for a month."]
    : s.filter === "all" ? ["Nothing needs you", "Other Spaces, GitHub, your apps and failing jobs show up here."]
      : ["Nothing from here", "Pick All to see the rest."];
  return `<div class="ib-empty"><span class="ib-empty-ic" aria-hidden="true">${xi("inbox")}</span>` +
    `<b>${esc(title)}</b><p>${esc(words)}</p></div>`;
}

/** @param {PageState} s */
function bodyHtml(s) {
  if (!s.entries) return s.failed ? "" : `<p class="ib-none" role="status">Reading the Inbox…</p>`;
  const { need, know } = grouped(s.entries, s.filter);
  if (!need.length && !know.length) return emptyHtml(s);
  if (s.view === "done") return groupHtml("Done", count(need.length + know.length, "item"), [...need, ...know], s);
  return groupHtml("Needs you", `${need.length} · each goes once you act on it`, need, s)
    + groupHtml("Worth knowing", "no badge · clears after a week", know, s);
}

/** @param {PageState} s */
function filtersHtml(s) {
  const counts = sourceCounts(s.entries ?? []);
  return FILTERS.map(([key, words]) =>
    `<button type="button" role="radio" aria-checked="${s.filter === key}" tabindex="${s.filter === key ? 0 : -1}" data-ib-src="${key}">` +
    `${esc(words)}${key !== "all" && counts[key] ? `<i>${counts[key]}</i>` : ""}</button>`).join("");
}

/** @param {boolean} busy */
const busyAttr = (busy) => busy ? ' aria-busy="true" disabled' : "";

/** @param {PageState} s */
export function pageHtml(s) {
  const views = /** @type {const} */ ([["open", "Open"], ["done", "Done"]]).map(([key, words]) =>
    `<button type="button" role="radio" aria-checked="${s.view === key}" tabindex="${s.view === key ? 0 : -1}" data-ib-view="${key}">` +
    `${esc(words)}${key === "open" && s.openCount ? `<i>${s.openCount}</i>` : ""}</button>`).join("");
  const markable = s.view === "open" && (s.entries ?? []).some((e) => e.stored);
  const about = "What reached you from outside your threads: other Spaces, GitHub, your apps and this machine";
  return `<div class="ib-page"><header class="ib-top"><h2 class="ib-h" id="inbox-h" tabindex="-1" title="${about}">` +
    `Everything else${s.openCount ? `<span>${s.openCount}</span>` : ""}</h2>` +
    `<div class="ib-acts"><button type="button" class="btn" data-ib="refresh"${busyAttr(s.checking)}>${xi("sync")}Check now</button>` +
    (markable ? `<button type="button" class="btn" data-ib="all"${busyAttr(s.busy.has("all"))}>${xi("check")}Mark all done</button>` : "") +
    `</div></header><div class="ib-bar"><div class="rt-seg" role="radiogroup" aria-label="Show">${views}</div>` +
    `<div class="ib-src" role="radiogroup" aria-label="From">${filtersHtml(s)}</div></div>` +
    (s.failed ? `<p class="ib-failed" role="alert">${esc(s.failed)}</p>` : "") +
    `<div class="ib-body">${bodyHtml(s)}</div></div>`;
}
