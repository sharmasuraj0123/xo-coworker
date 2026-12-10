// A project's Usage tab: its head, one board of totals and the day graph, then each runtime with its mark and share.
import assert from "node:assert/strict";
import { projectUsageHtml } from "../project-usage-view.js";

const data = { input: 600, output: 200, cacheRead: 150, cacheWrite: 50, totalTokens: 1000, sessionCount: 3,
  dailyBreakdown: [{ date: new Date().toISOString().slice(0, 10), tokens: 1000 }],
  sessions: [{ sessionId: "codex:p:storm:a", totalTokens: 250 }, { sessionId: "claude_code:p:storm:b", totalTokens: 745 },
    { sessionId: "hermes:p:storm:c", totalTokens: 5 }] };
const html = projectUsageHtml({ data, days: 30, loading: false, failed: false });

assert.match(html, /<section class="pu"><header class="set-ph"><h2[^>]*>Usage<\/h2>/, "the tab opens with its head, like Project");
assert.match(html, /<div class="pu-top">.*data-ps-days="30"/, "the periods sit beside the note");
assert.match(html, /<b class="pu-total">1,000<\/b><span class="pu-muted">tokens in 30 days · 3 recorded sessions/);
assert.match(html, /<dt>Input<\/dt><dd>600<\/dd><dd class="pu-muted">60%<\/dd>/, "each part of the total with its share");
assert.ok(html.indexOf("pu-board") < html.indexOf("Tokens each day") && html.indexOf("Tokens each day") < html.indexOf("Runtimes"),
  "the graph sits on the board, the runtimes under it");
const rows = [...html.matchAll(/<li style="--c:([^;]+);--share:([\d.]+)">.*?<\/li>/g)];
assert.deepEqual(rows.map((r) => r[1]), ["var(--viz-2)", "var(--viz-1)", "var(--viz-4)"], "most first, each in its runtime's colour");
assert.equal(rows[0][2], "1.0000", "the top runtime's bar is full");
assert.match(rows[0][0], /class="agm agm-claude"/, "a runtime shows its mark");
assert.match(rows[2][0], /&lt;1%/, "a sliver says less than one percent, not 0%");

const empty = projectUsageHtml({ data: { ...data, totalTokens: 0, sessions: [], dailyBreakdown: [] }, days: 7, loading: false,
  failed: false });
assert.match(empty, /class="set-empty"><b>No recorded usage in the last 7 days\.<\/b>/);
assert.doesNotMatch(empty, /pu-board/, "no empty board");
assert.equal([...html.matchAll(/<th scope="row">/g)].length, 7, "30 days with one day of work draw a week, not 29 empty days");
