// @ts-check

import assert from "node:assert/strict";
import { test } from "node:test";
import { deferred } from "../../../tests/lib/dom.mjs";
import { createConversationStops } from "../stops.js";
import { createPendingRunStops } from "../../../core/services/run-stops.js";

/** @param {{ stop: (session: string) => Promise<{ stopped?: boolean } | null>, running?: (view?: string) => import("../stop-types.d.ts").Run, notices?: string[] }} o */
function make({ stop, running = (view) => ({ kind: "chat", session: view ?? "a" }), notices = [] }) {
  return createConversationStops({
    world: { act: { turnOf: () => "turn", stop } },
    Kit: { COMMIT_MS: 3000 }, PROJ: () => "Project", announce() {}, schedule() {}, chatOf: () => null,
    pendingStops: createPendingRunStops(), heraldShow: (notice) => notices.push(notice.text), dismissStops() {},
    inUse: () => () => null, running, workingRuns: () => 0,
  });
}

test("Stop sends the stop on the click, with no undo window to wait out", async () => {
  const writes = [], notices = [];
  const stop = make({ notices, stop: (session) => { writes.push(session); return Promise.resolve({ stopped: true }); } });
  try {
    stop.stopRun();
    assert.deepEqual(writes, ["a"], "the stop goes out at once");
    assert.equal(stop.isStopping("a"), true, "the Stop button holds while the stop is on its way");
    await new Promise(setImmediate);
    assert.deepEqual(notices, ["Stopped"], "no 'Stopping' countdown with Undo, only the receipt");
    assert.equal(stop.isStopping("a"), false);
  } finally {
    stop.dispose();
  }
});

test("a second click while the stop is on its way sends nothing more, and a late answer after disposal says nothing", async () => {
  const result = deferred();
  const writes = [], notices = [];
  const stop = make({ notices, stop: (session) => { writes.push(session); return result.promise; } });
  stop.stopRun();
  stop.stopRun();
  assert.deepEqual(writes, ["a"]);
  stop.dispose();
  assert.equal(stop.isStopping("a"), false);
  result.resolve({ stopped: true });
  await new Promise(setImmediate);
  assert.deepEqual(notices, [], "the late write does not publish a receipt");
});

test("Interrupt on a plain chat's waiting message stops its turn at once, as a thread's does", async () => {
  const writes = [], notices = [];
  const stop = make({ notices, running: (view) => ({ kind: "chat", session: String(view).slice(2) }),
    stop: (session) => { writes.push(session); return Promise.resolve({ stopped: true }); } });
  try {
    stop.interruptRun("c:s1");
    assert.deepEqual(writes, ["s1"]);
    await new Promise(setImmediate);
    assert.deepEqual(notices, ["Interrupted"]);
  } finally {
    stop.dispose();
  }
});

test("a Stop that fails says so and offers Retry", async () => {
  const notices = [];
  const stop = make({ notices, stop: () => Promise.reject(new Error("offline")) });
  try {
    stop.stopRun();
    await new Promise(setImmediate);
    assert.deepEqual(notices, ["Couldn't stop it"]);
    assert.equal(stop.isStopping("a"), false);
  } finally {
    stop.dispose();
  }
});
