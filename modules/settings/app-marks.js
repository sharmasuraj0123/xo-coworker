// @ts-check

// An app's mark from vendor/app-marks, or its first letter in a tile when XO has no mark for it.

import { esc } from "../../core/platform/util.js";

const MARKS = new Set(["gmail", "googlecalendar", "googledocs", "googlesheets", "googleslides", "googlemeet", "notion", "slack",
  "figma", "telegram", "gdrive", "onedrive", "vercel"]);

/** Decoration beside the app's name, which says it. @param {string} id the toolkit id @param {string} name */
export function appMark(id, name) {
  if (MARKS.has(id)) return `<i class="apm apm-${id}" aria-hidden="true"></i>`;
  return `<i class="apm apm-letter" aria-hidden="true">${esc([...name.trim()][0]?.toUpperCase() || "?")}</i>`;
}
