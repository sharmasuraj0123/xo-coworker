// @ts-check

// What the panel's Artifacts tab shows, before any markup: the kind chips, and the things grouped as the tab draws them.

import { DAY_MS, dayOf, formatDate, short, startOfDay } from "../../core/platform/time.js";

/** @import { Made } from "./types.d.ts" */

/** @typedef {{ tid: string, title: string, at: number, items: Made[] }} MadeSet */

/** @typedef {{ k: string, word: string, as: "cards" | "sets", items: Made[] }} TabGroup */

/** @typedef {{ tid: string | null, chip?: string, q?: string, now?: number }} TabQuery */

/** @type {[string, string][]} */
export const CHIPS = [["all", "All"], ["image", "Images"], ["doc", "Docs"], ["link", "Links"]];
/** Code and branches aren't artifacts, so they have no chip; data reads as a document. @type {Record<string, string[]>} */
const CHIP_KINDS = { image: ["image"], doc: ["doc", "page", "data"], link: ["link"] };
/** The panel's short word for a kind: it sits under a name in 12 px. @type {Record<string, string>} */
export const WORD = { image: "Image", page: "Page", doc: "Doc", data: "Data", code: "Code", link: "Link", branch: "Branch" };

/** @param {Made} m @param {string} chip */
const inChip = (m, chip) => chip === "all" || (CHIP_KINDS[chip] || []).includes(m.kind);
/** A thing with a picture or a page to show is a card; a link or a branch is a row. @param {Made} m */
export const isCard = (m) => m.kind !== "link" && m.kind !== "branch";

/** When, as short as a 12 px line allows: "now", "4m", "2h", "Yesterday", "Wed", "Dec 9". @param {number} at */
export function ageOf(at, now = Date.now()) {
  if (now - at < DAY_MS) return short(at, now);
  if (dayOf(at, now) === "Yesterday") return "Yesterday";
  return formatDate(at, now - at < 6 * DAY_MS ? "weekday" : "monthDay");
}

/** @param {Made} m @param {string[]} words */
const matches = (m, words) => {
  const text = `${m.title || ""} ${m.name} ${m.path} ${m.threadTitle || ""}`.toLowerCase();
  return words.every((word) => text.includes(word));
};

/** Things by the thread that made them, the latest thread first (items come newest first). @param {Made[]} items @returns {MadeSet[]} */
export function setsOf(items) {
  /** @type {Map<string, MadeSet>} */
  const sets = new Map();
  for (const m of items) {
    const tid = m.tid || "";
    const set = sets.get(tid) || { tid, title: m.threadTitle || "Its thread", at: m.at, items: [] };
    set.items.push(m);
    sets.set(tid, set);
  }
  return [...sets.values()];
}

/** @param {Made[]} items @param {number} now @returns {[string, string, Made[]][]} */
function byDay(items, now) {
  const today = startOfDay(new Date(now));
  /** @type {[string, string, Made[]][]} */
  const days = [["today", "Today", []], ["yesterday", "Yesterday", []], ["week", "This week", []], ["older", "Earlier", []]];
  for (const m of items) days[m.at >= today ? 0 : m.at >= today - DAY_MS ? 1 : m.at >= today - 6 * DAY_MS ? 2 : 3][2].push(m);
  return days;
}

/** The tab's groups, empty ones dropped. @param {Made[]} all @param {TabQuery} opts @returns {TabGroup[]} */
export function tabGroups(all, { tid, chip = "all", q = "", now = Date.now() }) {
  // the thread you're on is what you came for, so it leads; elsewhere what's pinned leads, then the days, each by its thread
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = all.filter((m) => inChip(m, chip) && (!words.length || matches(m, words)));
  /** @type {TabGroup[]} */
  let groups;
  if (chip === "image") groups = byDay(shown, now).map(([k, word, items]) => ({ k, word, as: "cards", items }));
  else if (tid) {
    groups = [
      { k: "here", word: "This thread", as: "cards", items: shown.filter((m) => m.tid === tid) },
      { k: "earlier", word: "Earlier", as: "sets", items: shown.filter((m) => m.tid !== tid) },
    ];
  } else {
    groups = [{ k: "pinned", word: "Pinned", as: "cards", items: shown.filter((m) => m.pinned) },
      ...byDay(shown.filter((m) => !m.pinned), now).map(([k, word, items]) => /** @type {TabGroup} */ ({ k, word, as: "sets", items }))];
  }
  return groups.filter((group) => group.items.length);
}

/** Where a thing is, as Open's Where says it and its copy button copies it. @param {Made} m */
export const whereOf = (m) => (m.kind === "link" ? m.url || m.path : m.kind === "branch" ? m.git?.branch || m.name : m.path);
