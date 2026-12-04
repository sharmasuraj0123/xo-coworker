// @ts-check

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { api } from "../api.js";

const fixture = JSON.parse(readFileSync(new URL("./fixtures/connector-responses.json", import.meta.url), "utf8"));
const connector = "/connectors/github";
const issues = fixture.issues;
const detail = { body: "Example", comments: [{ author: { login: "sample-user" }, body: "A reply" }] };
const pulls = { pulls: [{ number: 2, title: "Example pull request", is_draft: false }] };

/** @type {[string, string, () => Promise<unknown>, object, object][]} */
const routes = [
  ["GET", connector + "/status", () => api.githubStatus(), fixture.connected, { ...fixture.connected, username: null }],
  ["POST", connector + "/cli/start", () => api.githubConnect(), fixture.start, { ...fixture.start, expires_in: "900" }],
  ["POST", connector + "/cli/poll", () => api.githubConnectPoll("sample-session"), fixture.pending, { status: "pending" }],
  ["POST", connector + "/cli/cancel", () => api.githubConnectCancel("sample-session"), { status: "cancelled" }, { status: false }],
  ["POST", connector + "/disconnect", () => api.githubDisconnect(), { status: "needs_auth" }, { status: "connected" }],
  ["GET", "/xo-projects/demo/github/issues", () => api.githubIssues("demo"), issues, { ...issues, untracked: "1" }],
  ["GET", "/xo-projects/demo/github/issues/1", () => api.githubIssue("demo", 1), detail, { ...detail, comments: [null] }],
  ["GET", "/xo-projects/demo/github/pulls", () => api.githubPulls("demo"), pulls, { pulls: [{ number: "2" }] }],
  ["GET", "/xo-projects/demo/github/pulls/2", () => api.githubPull("demo", 2), detail, { ...detail, conflicts: [1] }],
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
