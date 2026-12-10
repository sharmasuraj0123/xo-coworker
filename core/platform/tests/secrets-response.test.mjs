// The secrets reader passes xo-space's masked list through, refuses malformed answers, and sends a value only in a PATCH body.
import assert from "node:assert/strict";
import { test } from "node:test";
import { SECRET_NAME, secretsApi } from "../secrets-response.js";

const item = { key: "SAMPLE_KEY", is_set: true, preview: "••••••" };
const list = { items: [item, { key: "EMPTY_KEY", is_set: false, preview: null }], total: 2 };

const routes = [
  ["GET", "api/secrets", () => secretsApi.list(), list, { items: [{ ...item, preview: 4 }], total: 1 }],
  ["PATCH", "api/secrets/SAMPLE_KEY", () => secretsApi.set("SAMPLE_KEY", "sample-value"), item, { key: "SAMPLE_KEY" }],
  ["DELETE", "api/secrets/SAMPLE_KEY", () => secretsApi.remove("SAMPLE_KEY"), { key: "SAMPLE_KEY", deleted: true }, { deleted: "yes" }],
];

for (const [method, path, call, good, bad] of routes) {
  test(`${method} ${path} refuses a malformed answer`, async ({ mock }) => {
    let reply = good;
    mock.method(globalThis, "fetch", async (url, options) => {
      assert.equal(url, path);
      assert.equal(options.method, method);
      return Response.json(reply);
    });
    assert.deepEqual(await call(), good);
    reply = bad;
    await assert.rejects(call(), { code: "bad_answer" });
  });
}

test("a value travels only in the PATCH body, never in the address", async ({ mock }) => {
  const fetches = mock.method(globalThis, "fetch", async () => Response.json(item));
  await secretsApi.set("SAMPLE_KEY", "sample-value");
  const [url, options] = fetches.mock.calls[0].arguments;
  assert.doesNotMatch(String(url), /sample-value/);
  assert.deepEqual(JSON.parse(options.body), { value: "sample-value" });
});

test("a name is capitals, digits and underscores, not led by a digit", () => {
  for (const good of ["OPENAI_API_KEY", "_PRIVATE", "A1"]) assert.ok(SECRET_NAME.test(good), good);
  for (const bad of ["openai_key", "1KEY", "MY-KEY", "MY KEY", ""]) assert.ok(!SECRET_NAME.test(bad), bad);
});
