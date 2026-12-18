// @ts-check

// The Changes tab: how many files and lines changed and Follow, over Space's list and diff (or today's list where Space has none).

import { ICON } from "../../../core/ui/icons/names.js";
import { redraw } from "../../../core/ui/redraw.js";
import { countsHtml } from "../../../core/ui/components/counts.js";
import { part } from "../dom.js";
import { changesHtml } from "../threads/lists.js";

/** @import { ChangesPanel } from "../types.d.ts" */

/** @import { ChangesTabDeps } from "./types.d.ts" */

const FOLLOWING = "Following the agent: the file it changes shows here. Pick a file or scroll to stop.";
const FOLLOW = "Follow the agent: show each file it changes as it changes it";

/** @param {ChangesTabDeps} deps */
export function createChangesTab({ box, files }) {
  box.innerHTML = `<div class="stg-ctl" hidden><span class="stg-ctl-t"></span>` +
    `<button type="button" class="stg-pill" data-follow aria-pressed="false">${ICON.follow}<span class="stg-pw"></span></button></div>` +
    `<div class="cx-host"></div><div class="ch-old" hidden></div>`;
  const row = part(box, ".stg-ctl"), words = part(box, ".stg-ctl-t"), follow = part(box, "[data-follow]");
  const host = part(box, ".cx-host"), old = part(box, ".ch-old");
  let said = "", listed = "";

  /** @param {string} v @param {ChangesPanel | undefined} changes */
  function paint(v, changes) {
    const head = changes?.head() ?? null;
    host.hidden = !head;
    old.hidden = !!head;
    if (head) changes?.paint();
    else {
      const html = changesHtml(files.changes(v), v);
      if (html !== listed) { redraw(old, html); listed = html; }
    }
    row.hidden = !head?.count;
    if (!head?.count) return;
    const text = `${head.count} file${head.count === 1 ? "" : "s"}${countsHtml(head.total)}`;
    if (text !== said) { redraw(words, text); said = text; }
    follow.classList.toggle("is-on", head.follow);
    follow.setAttribute("aria-pressed", String(head.follow));
    follow.title = head.follow ? FOLLOWING : FOLLOW;
    const label = /** @type {HTMLElement} */ (follow.querySelector(".stg-pw"));
    const name = head.follow ? "Following" : "Follow";
    if (label.textContent !== name) label.textContent = name;
  }

  return { host, paint };
}
