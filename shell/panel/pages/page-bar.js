// @ts-check

// The row over a page: ← back to where it opened from, the page's own lead control, its title, and its actions.

import { esc } from "../../../core/platform/index.js";
import { ICON } from "../../../core/ui/icons/names.js";

/** @import { PageBarShown } from "./types.d.ts" */

/** The row's words, or "" when the page has nothing to put there. @param {PageBarShown} shown */
export function pageBarHtml({ page, spec, title, inside }) {
  const to = spec?.backTo?.(page.key) || inside;
  const lead = spec?.lead?.(page.key) || "";
  if (!to && !lead && !inside) return "";
  const back = to
    ? `<button type="button" class="stg-ic pg-back" data-stg-back title="Back to ${esc(to)} (Esc)" aria-label="Back to ${esc(to)}">` +
      `${ICON.back}</button>`
    : "";
  const heading = spec?.focusEntry ? ' data-page-heading role="heading" aria-level="2" tabindex="-1"' : "";
  return `${back}${lead}<b class="stg-name"${heading} title="${esc(title)}">${esc(title)}</b>`;
}
