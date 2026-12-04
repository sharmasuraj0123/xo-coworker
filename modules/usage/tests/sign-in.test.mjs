// Usage distinguishes runtime sign-in states when a stats request fails.
import assert from "node:assert/strict";
import { usageModule } from "../module.js";

const runtime = (name, signed_in, installed = true) => ({
  name, lifecycle: { name, state: "ready", installed, signed_in, actions: [] },
});
const runtimes = [
  runtime("claude_code", false), runtime("grok_build", null), runtime("antigravity", true),
  runtime("codex", true), runtime("something_new", false, false),
];
const failed = { detail: { code: "usage_unavailable", message: "Usage records could not be read." } };
const usage = { total_cost: 0, total_tokens: { input: 55, output: 0, cache_read: 0, cache_write: 0 }, daily: [], by_model: [] };
const asked = [];
let askedRuntimes = 0;
globalThis.fetch = async (input) => {
  const path = new URL(String(input), "https://space.invalid").pathname;
  if (path === "/api/chat/runtimes") { askedRuntimes++; return Response.json({ runtimes }); }
  asked.push(path);
  if (path.endsWith("/codex/usage")) return Response.json(usage);
  return Response.json(failed, { status: 500 });
};

let page, painted;
const settings = { bindPage: (_, value) => { page = value; }, paint: (_, html) => { painted = html; } };
// the app's own list of runtimes, which the page reads instead of asking for it again
const world = { state: { runtimes } };
usageModule.activate({ use: (id) => (id === "world" ? world : settings), effect: (run) => run() });
await page.open();
assert.match(painted, /class="set-note">Claude Code is not signed in\./);
assert.match(painted, /class="set-note">Checking whether Grok Build is signed in…/);
assert.doesNotMatch(painted, /class="set-err">[^<]*(Claude Code|Grok Build)/);
assert.match(painted, /class="set-err">Couldn't read Antigravity's usage\. Usage records could not be read\./);
assert.match(painted, /class="us-total">55<\/b>/);
assert.ok(!asked.some((path) => path.endsWith("/something_new/usage")));

runtimes.splice(0, runtimes.length, runtime("claude_code", false));
await page.open();
assert.match(painted, /Claude Code is not signed in\./);
assert.doesNotMatch(painted, /set-err|No usage in the last/);

runtimes.splice(0, runtimes.length, runtime("codex", true));
usage.total_tokens.input = 0;
await page.open();
assert.match(painted, /No usage in the last 30 days/);
assert.doesNotMatch(painted, /set-err/);

runtimes.splice(0, runtimes.length, runtime("grok_build", false, false));
asked.length = 0;
await page.open();
assert.deepEqual(asked, []);
assert.match(painted, /No usage in the last 30 days/);
assert.doesNotMatch(painted, /Grok Build|set-err/);
assert.equal(askedRuntimes, 0, "the runtimes come from the app's list, never a request of their own");
page.dispose();
