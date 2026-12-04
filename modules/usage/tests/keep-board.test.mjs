// A new period or a reopen keeps the board on screen, labelled with the days it shows, until the new numbers land.
import assert from "node:assert/strict";
import { ApiError } from "../../../core/platform/http.js";
import { createUsagePage } from "../page.js";

const tokens = (input) => ({ input, output: 0, cache_read: 0, cache_write: 0, reasoning: 0 });
const usage = (n) => ({ total_cost: 0, total_tokens: tokens(n), daily: [{ date: "2026-11-27", tokens: n }], by_model: [] });
/** Each read waits until the test settles it by `name:days`. */
const reads = new Map();
const read = (key) => {
  if (!reads.has(key)) {
    let settle = { resolve: () => {}, reject: () => {} };
    const promise = new Promise((resolve, reject) => { settle = { resolve, reject }; });
    reads.set(key, { promise, ...settle });
  }
  return reads.get(key);
};
const turns = async () => { for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0)); };
const settle = async (key, n) => { read(key).resolve(usage(n)); reads.delete(key); await turns(); };
const source = {
  runtimes: async () => [{ name: "claude_code" }, { name: "codex" }],
  usage: (name, days) => read(`${name}:${days}`).promise,
};
let painted = "";
const paints = [];
const page = createUsagePage({ paint: (_, html) => { painted = html; paints.push(html); } }, source);
/** @param {number} days */
const pick = (days) => page.click({ closest: (sel) => (sel === "[data-us-days]" ? { getAttribute: () => String(days) } : null) });

void page.open();
await turns();
await settle("claude_code:30", 900);
await settle("codex:30", 100);
assert.match(painted, /us-total">1,000</);
assert.match(painted, /tokens in 30 days/);
assert.doesNotMatch(painted, /aria-busy/);

pick(7);
await turns();
assert.match(painted, /us-total">1,000</, "the board stays while the new period is read");
assert.match(painted, /tokens in 30 days/, "still labelled with the days it shows");
assert.match(painted, /Reading the last 7 days…/, "and says what it is reading");
assert.match(painted, /data-us-days="7" aria-checked="true"/, "the period picked shows at once");
assert.match(painted, /us-board" aria-busy="true"/);
assert.doesNotMatch(painted, /Reading each runtime/, "the page isn't blanked");

await settle("codex:7", 40);
assert.match(painted, /us-total">40</, "the first answer replaces the board");
assert.match(painted, /tokens in 7 days/);
assert.match(painted, /Still reading Claude Code…/);
assert.doesNotMatch(painted, /Reading the last/);

await settle("claude_code:7", 60);
assert.match(painted, /us-total">100</);
assert.doesNotMatch(painted, /aria-busy|Still reading/);

pick(90);
await turns();
read("codex:90").reject(new ApiError(500, "usage_unavailable", "Usage records could not be read."));
reads.delete("codex:90");
await turns();
read("codex:90").reject(new ApiError(500, "usage_unavailable", "Still unavailable."));
reads.delete("codex:90");
await turns();
assert.match(painted, /us-total">100</, "a failure that lands first doesn't drop the board");
assert.match(painted, /tokens in 7 days/);
assert.doesNotMatch(painted, /set-err/, "nor shows under numbers it isn't about");
await settle("claude_code:90", 500);
assert.match(painted, /us-total">500</);
assert.match(painted, /tokens in 90 days/);
assert.match(painted, /set-err">Codex isn&#39;t responding/, "it shows with the period it belongs to");

paints.length = 0;
pick(7);
await turns();
pick(30);
await turns();
await settle("claude_code:7", 1);
await settle("codex:7", 1);
await settle("claude_code:30", 2);
await settle("codex:30", 2);
assert.match(painted, /tokens in 30 days/);
assert.match(painted, /us-total">4</);
assert.ok(!paints.some((html) => /tokens in 7 days/.test(html)), "a period left before it answered never reaches the board");

void page.open();
await turns();
assert.match(painted, /us-total">4</, "a reopen keeps the board too");
assert.match(painted, /Reading the last 30 days…/);
await settle("codex:30", 0);
assert.match(painted, /us-total">4</, "an answer with nothing to draw doesn't blank the board");
assert.doesNotMatch(painted, /Reading each runtime/);
await settle("claude_code:30", 3);
assert.match(painted, /us-total">3</);
assert.match(painted, /tokens in 30 days/);
page.dispose();

let runtimesFail = false;
const flaky = createUsagePage({ paint: (_, html) => { painted = html; } }, {
  runtimes: async () => { if (runtimesFail) throw new Error("offline"); return source.runtimes(); },
  usage: source.usage,
});
void flaky.open();
await turns();
await settle("claude_code:30", 7);
await settle("codex:30", 0);
const flakyPick = (days) => flaky.click({ closest: (sel) => (sel === "[data-us-days]" ? { getAttribute: () => String(days) } : null) });
flakyPick(7);
await turns();
runtimesFail = true;
flakyPick(90);
await turns();
assert.match(painted, /set-err/, "a failed read of the runtimes says so");
assert.doesNotMatch(painted, /Reading each runtime|Still reading|Reading the last/, "and nothing is left reading after it");
await settle("claude_code:7", 1);
await settle("codex:7", 1);
flaky.dispose();

const fresh = createUsagePage({ paint: (_, html) => { painted = html; } }, source);
void fresh.open();
await turns();
read("codex:30").reject(new ApiError(500, "usage_unavailable", "Usage records could not be read."));
reads.delete("codex:30");
await turns();
read("codex:30").reject(new ApiError(500, "usage_unavailable", "Still unavailable."));
reads.delete("codex:30");
await turns();
assert.match(painted, /set-err">Codex isn&#39;t responding/, "on a first open a failure shows while other runtimes load");
assert.match(painted, /Reading each runtime/);
await settle("claude_code:30", 5);
fresh.dispose();
console.log("usage keep board: passed");
