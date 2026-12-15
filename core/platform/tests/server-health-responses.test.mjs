// The server status, restart and doctor readers pass xo-space's answers through and refuse malformed ones.
import assert from "node:assert/strict";
import { test } from "node:test";
import { doctorApi } from "../doctor-response.js";
import { spaceServerApi, startedAt } from "../space-server-response.js";

const status = { status: "on", instance_id: "1765353120000000000", restart_mode: "managed", pid: 42, space_dir: "/srv/space", space_dir_exists: true };
const receipt = { ok: true, restarting: true, mode: "managed", instance_id: status.instance_id };
const leftover = {
  id: "runtime.leftover", key: "runtime.leftover:k1", level: "WARN", subject: "k1", path: "~/state/projects/k1",
  observed: "No project uses this data.", why_it_matters: "", details: {}, problem_key: "leftover:k1",
  title: "Runtime data that no project uses", consequence: "It takes 1.2 MB.", action: { kind: "move_runtime_leftover_aside" },
};
const report = {
  schema: 1, checked_at: "2026-12-10T10:41:00Z", duration_ms: 12, level: "WARN",
  summary: { OK: 1, WARN: 1, FAIL: 0, ERROR: 0 }, finding_counts: { OK: 0, WARN: 1, FAIL: 0, ERROR: 0 },
  roots: { state: "~/state", projects: "~/projects" },
  checks: [{ id: "disk", level: "OK", findings: [] }, { id: "runtime", level: "WARN", findings: [leftover] }],
  coverage: { complete: true, state_root_readable: true },
};
const moved = { moved: true, key: "k1", to: "~/state/quarantine/runtime-leftovers/k1-20261210", bytes: 1200, files: 3 };

const routes = [
  ["GET", "api/space/server/status", () => spaceServerApi.status(), status, { ...status, instance_id: 7 }],
  ["POST", "api/runtime-config/restart", () => spaceServerApi.restart(), receipt, { ...receipt, restarting: false }],
  ["GET", "api/doctor", () => doctorApi.report(), report,
    { ...report, checks: [{ id: "disk", level: "MAYBE", findings: [] }] }],
  ["POST", "api/doctor/runtime-leftovers/k1/move-aside", () => doctorApi.moveAside("k1"), moved, { ...moved, moved: false }],
];

for (const [method, path, call, good, bad] of routes) {
  test(`${method} ${path} refuses a malformed answer`, async ({ mock }) => {
    let reply = good;
    const fetches = mock.method(globalThis, "fetch", async (url, options) => {
      assert.equal(url, path);
      assert.equal(options.method, method);
      return Response.json(reply);
    });
    assert.deepEqual(await call(), good);
    reply = bad;
    await assert.rejects(call(), { code: "bad_answer" });
    assert.equal(fetches.mock.callCount(), 2);
  });
}

test("a finding's action and a check's error are optional, but typed when present", async ({ mock }) => {
  let reply = { ...report, checks: [{ id: "relay", level: "ERROR", findings: [], error: "OSError: gone" }], coverage: undefined };
  mock.method(globalThis, "fetch", async () => Response.json(reply));
  assert.equal((await doctorApi.report()).checks[0].error, "OSError: gone");
  reply = { ...report, checks: [{ id: "runtime", level: "WARN", findings: [{ ...leftover, action: "move" }] }] };
  await assert.rejects(doctorApi.report(), { code: "bad_answer" });
});

test("move aside sends JSON to the leftover's own route", async ({ mock }) => {
  const fetches = mock.method(globalThis, "fetch", async () => Response.json({ ...moved, key: "a b" }));
  await doctorApi.moveAside("a b");
  const [url, options] = fetches.mock.calls[0].arguments;
  assert.equal(url, "api/doctor/runtime-leftovers/a%20b/move-aside");
  assert.equal(options.headers["Content-Type"], "application/json");
  assert.equal(options.body, "{}");
});

test("the server's start time is read from its instance id, and only from a clock reading", () => {
  assert.equal(startedAt(status), Date.UTC(2025, 11, 10, 7, 52));
  assert.equal(startedAt({ ...status, instance_id: "abc" }), null);
  assert.equal(startedAt({ ...status, instance_id: "12" }), null);
});
