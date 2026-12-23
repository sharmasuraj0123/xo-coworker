// @ts-check

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { api } from "../api.js";
import { driveApi, magicPathApi, vercelApi } from "../connector-response.js";

const fixture = JSON.parse(readFileSync(new URL("./fixtures/connector-responses.json", import.meta.url), "utf8"));
const connector = "/connectors/github";
const deploy = "/deploy/demo";
const apps = { linked: null, name: "Demo", apps: [{ ...fixture.app, linkable: true, match: ["name", "repo"] }] };
const link = { config: fixture.config, commit: null, app: fixture.app };
const unlink = { unlinked: { app_id: null, name: "Demo" }, forgot: false, commit: null };
const stop = { stopped: true, run_id: "sample-run" };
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
  ["GET", deploy + "/apps", () => api.launchpadApps("demo"), apps, { ...apps, apps: [{ ...apps.apps[0], match: [123] }] }],
  ["GET", deploy + "/check", () => api.launchpadCheck("demo"), fixture.check, { ...fixture.check, fields: { name: null } }],
  ["GET", deploy + "/preflight", () => api.launchpadPreflight("demo"), fixture.preflight, { ...fixture.preflight, github: false }],
  ["POST", deploy + "/link", () => api.launchpadLink("demo", "sample-app"), link, { ...link, commit: false }],
  ["DELETE", deploy + "/link", () => api.launchpadUnlink("demo"), unlink, { ...unlink, forgot: null }],
  ["DELETE", deploy, () => api.launchpadStop("demo"), stop, { stopped: true }],
  ["POST", deploy + "/agent", () => api.launchpadAskAgent("demo", ""), fixture.agent, { ...fixture.agent, thread_ts: null }],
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

test("a Space without XO_LAUNCHPAD_URL: check says launchpad_url false, preflight an error and no sizes; a wrong type is refused, a null website isn't", async ({ mock }) => {
  const check = { ...fixture.check, prerequisites: { ...fixture.check.prerequisites, launchpad_url: false } };
  const { sizes, ...rest } = fixture.preflight.launchpad;
  assert.ok(sizes);
  const preflight = { ...fixture.preflight, launchpad: { ...rest, url: null, error: "launchpad_url_missing" } };
  let payload = check;
  mock.method(globalThis, "fetch", async () => Response.json(payload));
  assert.deepEqual(await api.launchpadCheck("demo"), check);
  payload = { ...check, prerequisites: { ...check.prerequisites, launchpad_url: "no" } };
  await assert.rejects(api.launchpadCheck("demo"), { code: "bad_answer" });
  payload = { ...check, launchpad_web_url: null };
  assert.deepEqual(await api.launchpadCheck("demo"), payload, "no website named: null");
  payload = { ...check, launchpad_web_url: 5 };
  await assert.rejects(api.launchpadCheck("demo"), { code: "bad_answer" });
  payload = preflight;
  assert.deepEqual(await api.launchpadPreflight("demo"), preflight);
  payload = { ...preflight, launchpad: { ...preflight.launchpad, url: 5 } };
  await assert.rejects(api.launchpadPreflight("demo"), { code: "bad_answer" });
  payload = { ...preflight, launchpad: { ...preflight.launchpad, error: false } };
  await assert.rejects(api.launchpadPreflight("demo"), { code: "bad_answer" });
});

const run = { type: "run", ts: "2026-11-23T01:00:00Z", run_id: "fixture", kind: "deploy", attached: true,
  started_at: "2026-11-23T01:00:00Z", after: 2 };

const progress = { type: "progress", ts: run.ts, run_id: "fixture", seq: 3, step: "release", data: { ready: 1, desired: 2 } };

for (const method of ["GET", "POST"]) {
  test(`${method} Launchpad streams only publish checked frames`, async ({ mock }) => {
    const watch = method === "GET";
    const path = deploy + (watch ? "/watch" : "");
    const resume = watch ? "?run=fixture&after=2" : "";
    const invalid = { ...progress, seq: 4, data: { ready: "1", desired: 2 } };
    const body = [run, invalid, progress].map((frame) => `data: ${JSON.stringify(frame)}\n\n`).join("");
    const reported = mock.method(console, "error", () => {});
    const fetches = mock.method(globalThis, "fetch", async (url, options) => {
      assert.equal(url, "api" + path + resume);
      assert.equal(options.method, method);
      assert.equal(new Headers(options.headers).get("Accept"), "text/event-stream");
      assert.equal(options.body, watch ? undefined : '{"name":"demo"}');
      return new Response(body, { headers: { "Content-Type": "text/event-stream" } });
    });
    const seen = [];
    const options = { signal: new AbortController().signal, on: (frame) => seen.push(frame) };
    const result = watch ? await api.launchpadWatch("demo", { ...options, run: "fixture", after: 2 })
      : await api.launchpadDeploy("demo", { name: "demo" }, options);
    assert.deepEqual(seen, [run, progress]);
    assert.deepEqual(result, { ended: false });
    assert.equal(reported.mock.callCount(), 1);
    assert.equal(reported.mock.calls[0].arguments[0].code, "bad_answer");
    assert.equal(fetches.mock.callCount(), 1);
  });
}

test("resuming a finished Launchpad stream accepts an empty 204", async ({ mock }) => {
  mock.method(globalThis, "fetch", async () => new Response(null, { status: 204 }));
  assert.deepEqual(await api.launchpadWatch("demo", { signal: new AbortController().signal, on: assert.fail }), { ended: true });
});
