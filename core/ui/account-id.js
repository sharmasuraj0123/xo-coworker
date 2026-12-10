// @ts-check
import { esc } from "../platform/util.js";
import { ICON } from "./icons/names.js";
import { redraw } from "./redraw.js";

/** @param {string} account @param {string} label @param {boolean} shown */
function content(account, label, shown) {
  const action = esc(`${shown ? "Hide" : "Show"} ${label}`);
  return `<button type="button" class="account-id-toggle" data-account-id aria-expanded="${shown}"` +
    ` aria-label="${action}" title="${action}">` +
    (shown ? ICON.eyeOff : `<span class="account-id-mask" aria-hidden="true">••••••••</span>${ICON.eye}`) + `</button>` +
    `<span class="account-id-readout" aria-live="polite">${shown ? `<code class="account-id-value">${esc(account)}</code>` : ""}</span>`;
}

/** @param {string} account @param {string} [label] @param {boolean} [shown] */
export function accountIdHtml(account, label = "account ID", shown = false) {
  return `<span class="account-id">${content(account, label, shown)}</span>`;
}

/** @param {Element | null} target */
export const accountIdButton = (target) => target?.closest("button[data-account-id]");

/** @param {Element} button @param {string} account */
export function toggleAccountId(button, account) {
  redraw(button.parentElement, content(account, "account ID", button.getAttribute("aria-expanded") !== "true"));
}
