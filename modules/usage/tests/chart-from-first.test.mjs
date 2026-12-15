// Overview's day chart starts at the first day anything was used (a week at least), not at a run of empty days before it.
import assert from "node:assert/strict";
import { createUsagePage } from "../page.js";

const tokens = (input, output) => ({ input, output, cache_read: 0, cache_write: 0, reasoning: 0 });
const dates = Array.from({ length: 30 }, (_, i) => new Date(Date.UTC(2026, 10, 11 + i)).toISOString().slice(0, 10));
/** @param {number} from the first day with tokens */
const usage = (from) => ({ total_cost: 0, total_tokens: tokens(90, 10), by_model: [],
  daily: dates.map((date, i) => ({ date, tokens: i >= from ? 100 : 0 })) });

/** @param {Record<string, object>} all */
async function paint(all) {
  let painted = "";
  const page = createUsagePage({ paint: (_, html) => { painted = html; } }, {
    runtimes: async () => Object.keys(all).map((name) => ({ name })),
    usage: async (name) => structuredClone(all[name]),
  });
  await page.open();
  page.dispose();
  return painted;
}
/** @param {string} html */
const days = (html) => [...html.matchAll(/<th scope="row">([^<]+)<\/th>/g)].map((m) => m[1]);

const late = days(await paint({ claude_code: usage(25) }));
assert.equal(late.length, 7, "a week, not 30 days of which 25 are empty");
assert.equal(late.at(-1), "10 Dec");
const early = days(await paint({ claude_code: usage(20), codex: usage(4) }));
assert.equal(early.length, 26, "from the earliest runtime's first day");
assert.equal(early[0], "15 Nov");
console.log("usage chart from first: passed");
