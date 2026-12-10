// The Space setup and runtime-config readers pass xo-space's answers through and refuse malformed ones.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runtimeConfigApi } from "../runtime-config-response.js";
import { spaceSetupApi } from "../space-setup-response.js";

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"));
const setup = fixture("space-setup");
const config = fixture("runtime-config");
const roots = { xo_projects_root: "/home/sample/work", quirq_state_root: "/home/sample/.quirq" };
const saved = { ok: true, saved: roots, status: config };

const routes = [
  ["GET", "api/space/setup/status", () => spaceSetupApi.status(), setup, { ...setup, xo: { status: "connected", user_id: 7 } }],
  ["GET", "api/runtime-config", () => runtimeConfigApi.read(), config,
    { ...config, roots: { ...config.roots, configured: { xo_projects_root: "/home/sample" } } }],
  ["PUT", "api/runtime-config/roots", () => runtimeConfigApi.saveRoots(roots), saved, { ...saved, status: { ...config, agents: null } }],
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

test("a Space not set up yet and accounts not checked read as such, without ids", async ({ mock }) => {
  const unset = { checked_at: setup.checked_at, space: { status: "not_configured", id: null, label: null, owner: null },
    xo: { status: "unavailable", user_id: null }, github: { status: "not_configured", username: null, source: null } };
  mock.method(globalThis, "fetch", async () => Response.json(unset));
  assert.deepEqual(await spaceSetupApi.status(), unset);
});

test("saving the folders sends both, and only them", async ({ mock }) => {
  const fetches = mock.method(globalThis, "fetch", async () => Response.json(saved));
  await runtimeConfigApi.saveRoots(roots);
  assert.deepEqual(JSON.parse(fetches.mock.calls[0].arguments[1].body), roots);
});
