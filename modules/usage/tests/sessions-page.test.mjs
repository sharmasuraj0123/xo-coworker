// Usage's Sessions and Trends tabs through the page: one read when either opens, the range, search, an open row, CSV and a failed read.
import assert from "node:assert/strict";
import { ApiError } from "../../../core/platform/http.js";
import { createUsagePage } from "../page.js";

const DAY = 86400000;
const iso = (daysAgo) => new Date(Date.now() - daysAgo * DAY).toISOString();
const session = (id, daysAgo, extra = {}) => ({
  id, key: `claude_code:${id}`, agent: "claude_code", project: "sample", project_path: "/home/sample/sample", started_at: iso(daysAgo),
  duration_sec: 4320, model: "claude-opus-5-5", turns: 41, tokens: 18400000, fresh: 2200000, output: 600000, cache_read: 14300000,
  cache_write: 1300000, cost: 9.12, cost_known: true, tools: [], subagents: [], ...extra,
});
const report = {
  sources: [{ id: "claude_code", label: "Claude Code" }],
  sessions: [
    session("s-new", 0, { tools: [{ name: "Bash", calls: 212, errors: 3 }],
      subagents: [{ id: "s-new/a", tokens: 6200000, turns: 9, cost: 1, cost_known: true }] }),
    session("s-other", 2, { project: "other", project_path: "/home/sample/other" }),
    session("s-old", 20),
  ],
  daily_models: [{ day: iso(0).slice(0, 10), agent: "claude_code", tokens: 18400000, cost: 9.12 }],
  daily_sessions: [{ day: iso(0).slice(0, 10), agent: "claude_code", session_key: "claude_code:s-new", tokens: 18400000 }],
};

let reads = 0, fail = false, painted = "";
const source = {
  runtimes: async () => [],
  usage: async () => { throw new Error("Overview isn't under test here"); },
  async sessions() {
    reads++;
    if (fail) throw new ApiError(503, "sessions_unavailable", "No session telemetry source is currently available.");
    return structuredClone(report);
  },
};
const page = createUsagePage({ paint: (_id, html) => { painted = html; } }, source);
/** A click on an element carrying `attr="value"`. */
const on = (attr, value = "") => ({ closest: (sel) => (sel === `[${attr}]` ? { getAttribute: () => value } : null) });
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

await page.open();
assert.equal(reads, 0, "Overview doesn't read the sessions");

assert.equal(page.click(on("data-us-tab", "sessions")), true);
assert.match(painted, /Reading the sessions/);
await settle();
assert.equal(reads, 1, "opening Sessions reads them");
assert.match(painted, /data-us-tab="sessions" aria-checked="true"/);
assert.match(painted, /Showing 3 of 3\./, "30 days by default, newest first");
assert.ok(painted.indexOf("s-new") < painted.indexOf("s-other"));
assert.match(painted, /<dt>Sessions<\/dt><dd>3<\/dd>/);
assert.match(painted, /<dd class="us-note">78% from cache<\/dd>/);
assert.match(painted, /<dt>Sub-agents<\/dt><dd>1<\/dd><dd class="us-note">in 1 session<\/dd>/);
assert.match(painted, /Opus 5\.5/, "the model as people read it");
assert.match(painted, /1h 12m/, "how long it ran");
assert.match(painted, /<div class="us-scroll"><table class="us-table">/, "a wide table scrolls in its own box, not the page");
assert.match(painted, /<td><span class="us-cut" title="\/home\/sample\/sample">sample<\/span><\/td>/,
  "a long project name is cut, with its whole path on hover");

page.click(on("data-us-days", "7"));
assert.match(painted, /Showing 2 of 2\./, "a shorter range drops the older session");
page.click(on("data-us-tab", "trends"));
page.click(on("data-us-tab", "sessions"));
await settle();
assert.equal(reads, 1, "switching tab or range doesn't read them again");

page.input({ id: "us-q", value: "other" });
assert.match(painted, /Showing 1 of 1\./, "the search narrows the rows");
assert.match(painted, /value="other"/);
page.input({ id: "us-q", value: "" });

assert.equal(page.click(on("data-us-row", "claude_code:s-new")), true);
assert.match(painted, /aria-expanded="true"/);
assert.match(painted, /Cache read<\/span><span class="us-bar" aria-hidden="true"><\/span><span class="us-mt">14\.3M/, "where its tokens went");
assert.match(painted, /1 sub-agent · 6\.2M tokens · 9 turns/, "its sub-agents");
assert.match(painted, /Bash<\/span>.*212 · 3 errors/, "and its tools");
assert.match(painted, /Claude Code session in \/home\/sample\/sample · ran 1h 12m · 41 turns/);
page.click(on("data-us-row", "claude_code:s-new"));
assert.doesNotMatch(painted, /aria-expanded="true"/, "a second click closes it");

const saved = [];
const realUrl = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
URL.createObjectURL = (blob) => { saved.push(blob); return "blob:sample"; };
URL.revokeObjectURL = () => {};
globalThis.document = { createElement: () => {
  const attrs = {};
  return { setAttribute: (k, v) => { attrs[k] = v; }, click: () => saved.push(attrs) };
} };
page.input({ id: "us-q", value: "other" });
page.click(on("data-us-csv"));
const [blob, link] = saved;
assert.match(link.download, /^sessions-\d{4}-\d{2}-\d{2}\.csv$/, "Export CSV downloads a file");
const csv = (await blob.text()).replace(/^﻿/, "").split("\r\n");
assert.equal(csv.length, 2, "only the rows the search and range keep");
assert.match(csv[1], /,other,\/home\/sample\/other,/);
Object.assign(URL, { createObjectURL: realUrl.create, revokeObjectURL: realUrl.revoke });
delete globalThis.document;

page.click(on("data-us-tab", "trends"));
assert.match(painted, /data-chart="bar"/, "Trends draws the days as bars");
assert.match(painted, /Tokens each day, cache included/);
page.click(on("data-us-trend", "table"));
assert.match(painted, /<th scope="col">Day<\/th>/, "or lists them as a table");
assert.match(painted, /<td class="us-num">1<\/td><td class="us-num">18\.4M<\/td><td class="us-num">\$9\.12<\/td>/);

fail = true;
await page.open();
assert.match(painted, /Couldn't read the sessions\. No session telemetry source is currently available\./, "a failed read says why");
fail = false;
page.click(on("data-us-reread"));
await settle();
assert.equal(reads, 3, "Try again reads them again");
assert.match(painted, /<th scope="col">Day<\/th>/, "and the view chosen stays");
page.dispose();
console.log("usage sessions page: passed");
