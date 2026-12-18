// @ts-check

// The Threads tab (Chats, on a chat): a filter field over the grouped list.

import { ICON } from "../../../core/ui/icons/names.js";
import { redraw } from "../../../core/ui/redraw.js";
import { part } from "../dom.js";
import { threadsHtml, agentsHtml } from "./lists.js";

/** @import { Group, ThreadsTabDeps } from "./list-types.d.ts" */

/** A clock's figures aren't a change: the list redraws only when something else in it did. @param {string} html */
const steady = (html) => html.replace(/(<span class="elapsed" data-since="\d+">)[^<]*/g, "$1");

/** @param {ThreadsTabDeps} deps */
export function createThreadsTab({ host, scope, folds, fold, lists }) {
  const { threads = null, chats = null, agents = () => [] } = lists;
  host.innerHTML = `<div class="tg-q"><label class="tg-qf">${ICON.search}<input type="search" data-tg-q placeholder="Filter threads" ` +
    `aria-label="Filter threads by title, summary or branch" aria-keyshortcuts="/" autocomplete="off" spellcheck="false"></label>` +
    `<kbd class="tg-k" aria-hidden="true">/</kbd></div><div class="tg-box"></div>`;
  const field = /** @type {HTMLInputElement} */ (part(host, "[data-tg-q]"));
  let query = "", drawn = "", view = "";
  let chatty = /** @type {boolean | null} */ (null);
  const filter = part(host, ".tg-q"), box = part(host, ".tg-box");
  const more = /** @type {Record<string, boolean>} */ ({});

  const firstRow = () => /** @type {HTMLElement | null} */ (box.querySelector("[data-go]"));

  /** @param {string} v */
  const isChats = (v) => !!chats?.is(v);
  /** @param {string} v @returns {Group[] | null} */
  const groups = (v) => isChats(v) ? chats?.groups(v, query.trim().toLowerCase()) ?? null : threads?.(v) ?? null;

  /** The field names what the list holds: chats on a chat, else threads. @param {boolean} on */
  function rename(on) {
    chatty = on;
    field.placeholder = on ? "Filter chats" : "Filter threads";
    field.setAttribute("aria-label", on ? "Filter chats by title, model or folder" : "Filter threads by title, summary or branch");
    field.value = "";
    query = "";
  }

  /** @param {string} v */
  function paint(v) {
    view = v;
    if (chatty !== isChats(v)) rename(isChats(v));
    const found = groups(v), q = query.trim().toLowerCase();
    filter.hidden = !found;
    const html = found || chatty
      ? threadsHtml(found || [], q, { folds: folds(), more, noun: chatty ? "chat" : "thread", none: chatty && !found ? chats?.note() : "" })
      : agentsHtml(agents(v), v);
    if (steady(html) === drawn) return;
    redraw(box, html);
    drawn = steady(html);
  }

  scope.listen(field, "input", () => { query = field.value; paint(view); });
  scope.listen(field, "keydown", (event) => {
    const e = /** @type {KeyboardEvent} */ (event);
    if (e.key === "Escape" && field.value) { e.preventDefault(); e.stopPropagation(); clear(); return; }
    if (e.key !== "ArrowDown" && e.key !== "Enter") return;
    const row = /** @type {HTMLElement | null} */ (box.querySelector("[data-go]"));
    if (!row) return;
    e.preventDefault();
    if (e.key === "Enter") row.click(); else row.focus();
  });
  scope.listen(host, "click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const group = target?.closest("[data-tg-fold]")?.getAttribute("data-tg-fold");
    if (group) {
      fold(group);
      paint(view);
      /** @type {HTMLElement | null} */ (box.querySelector(`[data-tg-fold="${CSS.escape(group)}"]`))?.focus({ preventScroll: true });
      return;
    }
    const shown = target?.closest("[data-tg-more]")?.getAttribute("data-tg-more");
    if (shown) { more[shown] = true; paint(view); return; }
    if (target?.closest("[data-tg-clear]")) { clear(); field.focus(); }
  });

  function clear() { field.value = ""; query = ""; paint(view); }

  return {
    paint,
    /** The tab's name and icon here. @param {string} v */
    looks: (v) => isChats(v) ? { label: "Chats", icon: "chat" } : { label: "Threads", icon: "threads" },
    /** Something here needs you. @param {string} v */
    needs: (v) => !isChats(v) && !!threads?.(v).some((group) => group.k === "needs" && group.rows.length),
    /** / in the panel: to the filter. */
    find() { if (filter.hidden) return false; field.focus({ preventScroll: true }); field.select(); return true; },
    first: () => firstRow() ?? (filter.hidden ? null : field),
    /** Back to the top of the list. */
    top() { host.scrollTop = 0; },
  };
}
