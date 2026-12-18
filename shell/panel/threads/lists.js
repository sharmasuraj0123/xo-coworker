// @ts-check

import { matchesThread } from "../../../core/services/world/match-thread.js";
import { ICON } from "../../../core/ui/icons/names.js";
import { ARC } from "../../../core/ui/icons/icon.js";
import { esc, since } from "../../../core/platform/index.js";
import { fileIcon } from "../../../core/ui/icons/fileicons.js";
/** @import { Agent, Change, Group, ListOptions, Row } from "./list-types.d.ts" */

const FOLD_IC = ICON.chevron;

/** Waiting and Done show their first few, then "Show N more". @type {Record<string, number>} */
const SHOW = { needs: Infinity, working: Infinity, waiting: 5, done: 5, recent: 10 };

const none = (/** @type {string} */ words) => `<p class="fr-none">${words}</p>`;

/** @param {string} q @param {string} noun */
const noMatch = (q, noun) => `<p class="fr-none tg-none">No ${noun} matches “${esc(q)}”. ` +
  `<button type="button" class="tg-clear" data-tg-clear>Clear the filter</button></p>`;

/** A group's head folds it; "Show N more" under its first few. @param {string} attr @param {string} words */
const groupButton = (attr, words, more = false) => `<li class="tg-h"><button type="button" class="tg-b${more ? " tg-more" : ""}" ${attr}>` +
  `${words}<span class="tg-ch" aria-hidden="true">${FOLD_IC}</span></button></li>`;

/** @param {Row} r */
function threadRow(r) {
  const idle = r.state === "working" || r.state === "needs" ? "" : " is-idle";
  const on = r.on ? " is-on" : "", current = r.on ? ' aria-current="page"' : "";
  const mark = r.state === "working" ? ARC
    : r.state === "needs" ? `<i class="ag-wait ag-need">${ICON.diamond}</i>`
    : r.state === "done" ? `<i class="ag-wait ag-done">${ICON.check}</i>` : "";
  const when = r.since ? `<span class="elapsed" data-since="${r.since}">${since(r.since)}</span>` : esc(r.at || "");
  return `<li><button type="button" class="ag-r${idle}${on}"${current} data-go="${esc(r.go)}" ` +
    `aria-label="${esc(`${r.title}. ${r.word}`)}">` +
    `<span class="ag-ic"${r.color ? ` style="--c:${esc(r.color)}"` : ""} aria-hidden="true">` +
    `${r.icon ?? (r.coord ? ICON.project : ICON.threadOne)}${mark}</span>` +
    `<span class="ag-t"><b>${esc(r.title)}</b><span class="ag-activity">` +
    `<span class="ag-doing">${r.subHtml || esc(r.sub || r.word)}</span></span></span>` +
    `<span class="ag-tm"><span class="ag-when">${when}</span>${r.mark ? `<span class="ag-mk">${r.mark}</span>` : ""}</span></button></li>`;
}

/** @param {Group[]} groups @param {string} q @param {ListOptions} options */
export function threadsHtml(groups, q = "", { folds, more: shownMore, noun = "thread", none: empty = "" }) {
  if (q) {
    const words = q.split(/\s+/);
    groups = groups.map((x) => ({ ...x, rows: x.rows.filter((r) => matchesThread(r, words)) })).filter((x) => x.rows.length);
    if (!groups.length) return noMatch(q, noun);
  }
  if (!groups || !groups.length) return none(esc(empty || `No ${noun}s here yet.`));
  return `<ul class="ag-list tg-list">${groups.map((x) => {
    const folded = !q && !!folds?.[x.k], n = x.rows.length, cap = q || shownMore?.[x.k] ? Infinity : SHOW[x.k] ?? 5;
    const head = groupButton(`data-tg-fold="${x.k}" aria-expanded="${!folded}"`,
      `<span class="tg-w">${esc(x.word)}</span><span class="fr-n">${n}</span>`);
    if (folded) return head;
    const shown = x.rows.slice(0, cap);
    const rest = n > shown.length
      ? groupButton(`data-tg-more="${x.k}" aria-expanded="false"`, `<span class="tg-w">Show ${n - shown.length} more</span>`, true) : "";
    return head + shown.map(threadRow).join("") + rest;
  }).join("")}</ul>`;
}

/** @param {Agent} a @param {string} v */
function agentRow(a, v) {
  const on = a.go === v ? " is-on" : "", current = a.go === v ? ' aria-current="page"' : "";
  const mark = a.waiting ? `<i class="ag-wait">${ICON.pause}</i>` : a.busy ? ARC : "";
  const at = a.busy && a.since != null && Number.isFinite(a.since) ? a.since : null;
  const when = at != null ? `<span class="elapsed" data-since="${at}">${since(at)}</span>` : "";
  return `<li><button type="button" class="ag-r${a.busy ? "" : " is-idle"}${on}"${current} data-go="${esc(a.go)}" ` +
    `title="Open ${esc(a.title)}">` +
    `<span class="ag-ic" style="--c:${esc(a.color)}" aria-hidden="true">${ICON.threadOne}${mark}</span>` +
    `<span class="ag-t"><b>${esc(a.title)}</b><span class="ag-activity"><span class="ag-doing">${esc(a.doing)}</span></span></span>` +
    `<span class="ag-tm">${when}</span></button></li>`;
}

/** @param {Agent[]} list @param {string} v */
export function agentsHtml(list, v) {
  if (!list.length) return none("No agent is working here right now.");
  return `<ul class="ag-list">${list.map((a) => agentRow(a, v)).join("")}</ul>`;
}

/** @param {Change} x */
function changeRow(x) {
  const slash = x.path.lastIndexOf("/"), name = x.path.slice(slash + 1), dir = slash >= 0 ? x.path.slice(0, slash) : "";
  const mark = x.live ? "live" : x.mark;
  return `<li><button type="button" class="ch-r" data-change="${esc(x.rel)}" data-change-project="${esc(x.project)}" ` +
    `title="${esc(`${x.path} · ${x.who}`)}">` +
    `<span class="ch-i">${fileIcon(x.path)}</span>` +
    `<span class="ch-copy"><span class="ch-n">${esc(name)}</span>${dir ? `<span class="ch-path">${esc(dir)}</span>` : ""}</span>` +
    `<span class="ch-m m-${esc(mark)}">${esc(x.live ? "editing" : x.mark)}</span></button></li>`;
}

/** @param {Change[]} list @param {string} v */
export function changesHtml(list, v) {
  const place = v === "inbox" || v === "ws";
  if (!list.length) return none(place ? "Open a project or thread to see what its agents changed." : "Nothing changed here yet.");
  return `<ul class="ch-list">${list.map(changeRow).join("")}</ul>`;
}
