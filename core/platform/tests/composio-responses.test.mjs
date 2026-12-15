// @ts-check

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { composioApi } from "../composio-response.js";

const fixture = JSON.parse(readFileSync(new URL("./fixtures/composio-responses.json", import.meta.url), "utf8"));
const base = "/connectors/composio";
const keyState = { key_configured: true, key_source: "file" };
const noKey = { key_configured: false, key_source: null };
const toolkit = fixture.toolkits.toolkits[0];

/** @type {[string, string, () => Promise<unknown>, object, object][]} */
const routes = [
  ["GET", base + "/toolkits", () => composioApi.toolkits(), fixture.toolkits,
    { ...fixture.toolkits, toolkits: [{ ...toolkit, workspace_enabled: "yes" }] }],
  ["PUT", base + "/api-key", () => composioApi.saveKey("sample-key"), keyState, { ...keyState, key_source: "disk" }],
  ["DELETE", base + "/api-key", () => composioApi.removeKey(), noKey, { key_configured: "no" }],
  ["POST", base + "/gmail/connect", () => composioApi.connect("gmail", "OAUTH2"), fixture.connect, { auth_url: 7 }],
  ["GET", base + "/gmail/status?connection_request_id=cr_sample", () => composioApi.connectStatus("gmail", "cr_sample"),
    { status: "ACTIVE", connected_account_id: "ca_sample1" }, { connected_account_id: "ca_sample1" }],
  ["GET", base + "/gmail/accounts", () => composioApi.accounts("gmail"), fixture.accounts,
    { ...fixture.accounts, accounts: [{ connected_account_id: "ca_sample1" }] }],
  ["POST", base + "/gmail/accounts/ca_sample1/unlink", () => composioApi.unlink("gmail", "ca_sample1"), fixture.scope,
    { ...fixture.scope, pinned_account_ids: [1] }],
  ["PUT", base + "/gmail/scope", () => composioApi.useHere("gmail", true), fixture.scope, { toolkit: "gmail" }],
  ["GET", base + "/gmail/tools", () => composioApi.tools("gmail"), fixture.tools, { tools: [{ slug: "GMAIL_SEND_EMAIL" }] }],
  ["PUT", base + "/gmail/prefs", () => composioApi.allow("gmail", { GMAIL_SEND_EMAIL: false }),
    { actions: { GMAIL_SEND_EMAIL: false } }, { actions: { GMAIL_SEND_EMAIL: "off" } }],
];

for (const [method, path, call, good, bad] of routes) {
  test(`${method} ${path} only publishes a valid reply`, async ({ mock }) => {
    let payload = good;
    const fetches = mock.method(globalThis, "fetch", async (url, options) => {
      assert.equal(url, "api" + path);
      assert.equal(options.method, method);
      return Response.json(payload);
    });
    assert.deepEqual(await call(), good);
    payload = bad;
    await assert.rejects(call(), { code: "bad_answer" });
    assert.equal(fetches.mock.callCount(), 2);
  });
}

test("the key, a scheme and a choice of actions are sent as the server reads them", async ({ mock }) => {
  const bodies = [];
  mock.method(globalThis, "fetch", async (url, options) => {
    bodies.push(JSON.parse(options.body));
    return Response.json(url.endsWith("/api-key") ? keyState : url.endsWith("/prefs") ? { actions: {} } : fixture.connect);
  });
  await composioApi.saveKey("sample-key");
  await composioApi.connect("telegram", "API_KEY");
  await composioApi.allow("gmail", { GMAIL_SEND_EMAIL: false });
  assert.deepEqual(bodies, [{ api_key: "sample-key" }, { auth_scheme: "API_KEY" }, { actions: { GMAIL_SEND_EMAIL: false } }]);
});
