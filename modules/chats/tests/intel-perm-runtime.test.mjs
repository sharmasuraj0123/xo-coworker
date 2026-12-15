// A thread's permission picker offers only the modes its runtime takes; a project's offers both.

import assert from "node:assert/strict";
import { permOf, permPage, permWords } from "../intel-perm.js";

const modes = (values) => ({ features: { features: { "permissions.mode": { values } } } });
const runtimes = [
  { name: "codex", ...modes(["ask", "auto", "bypass"]) },
  { name: "solo", ...modes(["ask", "auto"]) },
  { name: "grok_build" },
];
const project = { chatId: "chat", permissionMode: "skip" };
const threads = { a: "codex", b: "solo", c: "grok_build" };
const world = {
  state: { runtimes },
  project: () => project,
  thread: (id) => ({ id, chatId: "chat", project: "demo", session: { agent: threads[id] }, permissionMode: null }),
};
const rows = (s) => [...permPage(permOf(world, s), "").matchAll(/data-lperm="([^"]*)"/g)].map((m) => m[1]);
const words = (s) => permWords(permOf(world, s)).replace(/<[^>]+>/g, "");

assert.deepEqual(rows("t:b"), ["", "auto"], "a runtime without bypass isn't offered Skip");
assert.equal(words("t:b"), "Dangerously Skip (not on solo)", "and its row says the project's mode doesn't apply on it");
assert.deepEqual(rows("t:a"), ["", "auto", "skip"]);
assert.equal(words("t:a"), "Dangerously Skip (project default)");
assert.deepEqual(rows("t:c"), ["", "auto", "skip"], "a runtime that lists no modes keeps both");
assert.deepEqual(rows("p:demo"), ["auto", "skip"], "a project's threads can run anywhere: both");
