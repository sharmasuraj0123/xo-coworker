// A thread's permission picker offers only the modes its runtime takes; a project's offers all three.

import assert from "node:assert/strict";
import { permOf, permPage, permWords } from "../intel-perm.js";

const modes = (values) => ({ features: { features: { "permissions.mode": { values } } } });
const runtimes = [
  { name: "codex", ...modes(["ask", "auto", "auto_reviewed", "bypass"]) },
  { name: "opencode", ...modes(["ask", "auto", "bypass"]) },
  { name: "grok_build" },
];
const project = { chatId: "chat", permissionMode: "auto_xo" };
const threads = { a: "codex", b: "opencode", c: "grok_build" };
const world = {
  state: { runtimes },
  project: () => project,
  thread: (id) => ({ id, chatId: "chat", project: "demo", session: { agent: threads[id] }, permissionMode: null }),
};
const rows = (s) => [...permPage(permOf(world, s), "").matchAll(/data-lperm="([^"]*)"/g)].map((m) => m[1]);
const words = (s) => permWords(permOf(world, s)).replace(/<[^>]+>/g, "");

assert.deepEqual(rows("t:b"), ["", "auto", "skip"], "OpenCode takes no Auto + XO, so its thread isn't offered it");
assert.equal(words("t:b"), "Auto + XO (not on OpenCode)", "and its row says the project's mode doesn't apply on it");
assert.deepEqual(rows("t:a"), ["", "auto", "auto_xo", "skip"]);
assert.equal(words("t:a"), "Auto + XO (project default)");
assert.deepEqual(rows("t:c"), ["", "auto", "auto_xo", "skip"], "a runtime that lists no modes keeps all three");
assert.deepEqual(rows("p:demo"), ["auto", "auto_xo", "skip"], "a project's threads can run anywhere: all three");
