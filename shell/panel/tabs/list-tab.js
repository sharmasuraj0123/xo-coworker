// @ts-check

// A list tab's body (Automations, Agents): how many there are and its New, over the rows its module draws.

import { ICON } from "../../../core/ui/icons/names.js";
import { part } from "../dom.js";

/** @import { ListTabDeps } from "./types.d.ts" */

/** @import { TabPanel } from "../types.d.ts" */

/** @param {number} n @param {string} noun */
const counted = (n, noun) => n ? `${n} ${noun}${n === 1 ? "" : "s"}` : `No ${noun}s yet`;

/** @param {ListTabDeps} deps */
export function createListTab({ box, scope }) {
  box.innerHTML = `<div class="stg-ctl" hidden><span class="stg-ctl-t"></span>` +
    `<button type="button" class="stg-pill" data-stg-new hidden>${ICON.plus}<span></span></button></div>` +
    `<div class="stg-lt"></div>`;
  const row = part(box, ".stg-ctl"), words = part(box, ".stg-ctl-t");
  const add = part(box, "[data-stg-new]"), host = part(box, ".stg-lt");
  let view = "";
  let shown = /** @type {TabPanel | undefined} */ (undefined);
  scope.listen(add, "click", () => shown?.create?.(view));

  return {
    /** Where the module's rows go. */
    host,
    /** @param {string} v @param {TabPanel | undefined} panel */
    paint(v, panel) {
      view = v;
      shown = panel;
      const noun = panel?.noun;
      row.hidden = !panel || !noun;
      if (!panel) return;
      if (noun) {
        words.textContent = counted(panel.count?.(v) ?? 0, noun);
        add.hidden = !panel.create;
        part(add, "span").textContent = `New ${noun}`;
      }
      panel.paint(v);
    },
  };
}
