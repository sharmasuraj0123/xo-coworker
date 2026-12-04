// The Usage page's runtimes come from the list the app already holds; it reads them itself only before that list exists.
import assert from "node:assert/strict";
import { createUsageSource } from "../source.js";

const claude = { name: "claude_code", lifecycle: { name: "claude_code", state: "ready", installed: true, signed_in: true, actions: [] } };
const antigravity = { name: "antigravity", lifecycle: { name: "antigravity", state: "missing", installed: false, signed_in: false, actions: [] } };
const codex = { name: "codex", health: { logged_in: false } };
const grok = { name: "grok_build", lifecycle: { name: "grok_build", state: "ready", installed: true, signed_in: true, actions: [] } };

let fetches = 0, fetchedWith = null;
const world = { state: { runtimes: [claude, antigravity, codex] } };
const readUsage = async (...args) => ({ args });
const source = createUsageSource({
  world,
  fetchRuntimes: async (signal) => { fetches++; fetchedWith = signal; return { runtimes: [claude, antigravity, codex] }; },
  readUsage,
});
const { signal } = new AbortController();

assert.deepEqual(await source.runtimes(signal), [{ name: "claude_code", signedIn: true }, { name: "codex", signedIn: false }],
  "installed runtimes, with whether each is signed in");
await source.runtimes(signal);
assert.equal(fetches, 0, "the app's list is used: no request of its own");

world.state.runtimes = [{ name: "codex", lifecycle: { installed: false } }];
assert.deepEqual(await source.runtimes(signal), [], "a missing Codex is omitted from Usage");
world.state.runtimes = [{ name: "codex", lifecycle: { installed: true }, health: { error: { code: "cli_missing" } } }];
assert.deepEqual(await source.runtimes(signal), [], "a missing CLI overrides a stale installed flag");

world.state.runtimes = [grok];
assert.deepEqual(await source.runtimes(signal), [{ name: "grok_build", signedIn: true }], "the list is read when asked, not kept");
assert.equal(fetches, 0);

world.state.runtimes = [];
assert.deepEqual(await source.runtimes(signal), [], "an empty list is an answer");
assert.equal(fetches, 0);

world.state.runtimes = null;
assert.deepEqual(await source.runtimes(signal), [{ name: "claude_code", signedIn: true }, { name: "codex", signedIn: false }],
  "before the app has read the list, it reads it itself");
assert.equal(fetches, 1);
assert.equal(fetchedWith, signal, "and that read stops with the page's");

assert.deepEqual(await source.usage("codex", 7, signal), { args: ["codex", 7, signal] }, "usage is read as asked");
console.log("usage source: passed");
