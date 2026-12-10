// @ts-check

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { api } from "../api.js";
import { driveApi, magicPathApi, vercelApi } from "../connector-response.js";

const fixture = JSON.parse(readFileSync(new URL("./fixtures/connector-responses.json", import.meta.url), "utf8"));
const connector = "/connectors/github";
const issues = fixture.issues;
const detail = { body: "Example", comments: [{ author: { login: "sample-user" }, body: "A reply" }] };
const pulls = { pulls: [{ number: 2, title: "Example pull request", is_draft: false }] };
const vercel = "/connectors/vercel";
const magicpath = "/connectors/magicpath";
const drive = driveApi("gdrive");
const user = fixture.magicpath.user;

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
  ["GET", vercel + "/status", () => vercelApi.status(), fixture.vercel, { ...fixture.vercel, status: "signed_in" }],
  ["POST", vercel + "/token", () => vercelApi.saveToken("sample-token"), fixture.vercel, { status: "needs_auth" }],
  ["GET", vercel + "/oauth/start", () => vercelApi.signIn(), fixture.vercelSignIn, { ...fixture.vercelSignIn, reachable_callback: "no" }],
  ["POST", vercel + "/oauth/exchange", () => vercelApi.finish("http://127.0.0.1:5002/callback?code=c&state=s"), fixture.vercel,
    { ...fixture.vercel, username: 7 }],
  ["POST", vercel + "/disconnect", () => vercelApi.signOut(), { status: "needs_auth" }, { status: "gone" }],
  ["GET", magicpath + "/status", () => magicPathApi.status(), fixture.magicpath, { ...fixture.magicpath, user: { id: 1 } }],
  ["POST", magicpath + "/setup", () => magicPathApi.setup(), { ok: true, summary: "skill installed; CLI installed" }, { ok: "yes" }],
  ["POST", magicpath + "/login", () => magicPathApi.signIn(), { login_url: "https://magicpath.example/auth/cli" }, { port: 5002 }],
  ["POST", magicpath + "/login", () => magicPathApi.finish("a.b.c"), { ok: true, user }, { ok: true, user: "sample" }],
  ["POST", magicpath + "/logout", () => magicPathApi.signOut(), { ok: true, logged_in: false }, { ok: true, logged_in: true }],
  ["GET", "/connectors/gdrive/remotes", () => drive.remotes(), fixture.driveRemotes, { remotes: [{ name: "work" }] }],
  ["POST", "/connectors/gdrive/remotes", () => drive.add("work"), { session_id: "s1", status: "pending" }, { status: "pending" }],
  ["GET", "/connectors/gdrive/sessions/s1", () => drive.session("s1"), fixture.driveSession, { status: "waiting" }],
  ["POST", "/connectors/gdrive/sessions/s1/submit", () => drive.submit("s1", "sample-code"), { ok: true }, { ok: false }],
  ["POST", "/connectors/gdrive/sessions/s1/cancel", () => drive.cancel("s1"), { ok: true }, {}],
  ["DELETE", "/connectors/gdrive/remotes/work", () => drive.remove("work"), null, {}],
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
