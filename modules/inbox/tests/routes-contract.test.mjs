// @ts-check

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { inboxApis } from "../apis.js";
import { badgeCount, markable } from "../model.js";
import { createInboxStore } from "../store.js";

const fixture = (name) => JSON.parse(readFileSync(new URL(`../../../core/platform/tests/fixtures/${name}.json`, import.meta.url), "utf8"));
/** @type {{ paths: Record<string, string[]> }} */
const snapshot = fixture("openapi-routes");
const connectors = fixture("connector-responses");
const apps = fixture("composio-responses");
const schedules = fixture("project-schedule-responses");

const NOW = Date.parse("2026-12-10T12:00:00Z");
/** @param {string} id @param {Record<string, unknown>} over */
const item = (id, over) => ({ id, ts: "2026-12-10T10:00:00Z", source: "api", kind: "note", title: "A note", body: "",
  project_id: null, pid: null, link: null, url: null, status: "new", key: null, ...over });
const fetched = item("0000000a", { source: "sharing", kind: "sharing.fetched", title: "2 new commits", project_id: "sample" });
const broken = item("0000000b", { source: "sharing", kind: "sharing.error", title: "Sharing couldn't reach the relay" });
const issue = item("0000000c", { source: "issues", kind: "issue.open", title: "Issue #7 in sample: Fix the build",
  project_id: "sample", url: "https://example.com/sample/issues/7" });
const session = item("0000000d", { source: "timeline", kind: "session.started", title: "Session started" });
const old = item("0000000e", { status: "done", title: "An older note" });
const run = (status) => ({ ts: "2026-12-10T09:00:00Z", type: "job.run", job_id: "sample check", started_at: "2026-12-10T09:00:00Z",
  finished_at: "2026-12-10T09:00:00Z", trigger: "schedule", status, returncode: 1, duration_seconds: 0.3, output_tail: "1 test failed" });
const job = { ...schedules.job, last_result: run("failed") };

/** Every answer by "METHOD path", the path written as the OpenAPI snapshot writes it. */
const replies = new Map([
  ["GET /api/inbox?status=open", () => ({ schema: 1, updated_at: null, counts: { new: 4, seen: 0, done: 1 }, items: [fetched, broken, issue, session] })],
  ["GET /api/inbox?status=done", () => ({ schema: 1, updated_at: null, counts: { new: 4, seen: 0, done: 1 }, items: [old] })],
  ["PATCH /api/inbox", (body) => ({ updated: body.ids.length, missing: [] })],
  ["PATCH /api/inbox/{item_id}", (body) => ({ ...broken, status: body.status })],
  ["DELETE /api/inbox/{item_id}", () => ({ item_id: old.id, deleted: true })],
  ["GET /api/schedules", () => ({ jobs: [job, schedules.agentJob] })],
  ["GET /api/schedules/{job_id}/runs", () => ({ job_id: job.id, runs: [run("failed"), run("failed"), run("ok")], log_path: null })],
  ["GET /api/connectors/github/status", () => ({ ...connectors.connected, valid: false })],
  ["GET /api/connectors/vercel/status", () => connectors.vercel],
  ["GET /api/connectors/gdrive/remotes", () => ({ remotes: [{ ...connectors.driveRemotes.remotes[0], complete: false }] })],
  ["GET /api/connectors/onedrive/remotes", () => connectors.driveRemotes],
  ["GET /api/connectors/composio/toolkits", () => ({ ...apps.toolkits, toolkits: apps.toolkits.toolkits.map((t) =>
    t.id === "gmail" ? { ...t, status: "EXPIRED" } : t) })],
  ["POST /api/project-sharing/check", () => ({ ok: true })],
  ["POST /api/xo-projects/{project_id}/apply", () => ({ project_id: "sample", branch: "main", applied: 2, head: null })],
]);

/** @type {string[]} */
let requests = [];
/** @type {unknown[]} */
let bodies = [];
const realFetch = globalThis.fetch;

/** @param {RequestInfo | URL} input @param {RequestInit} [init] */
async function fakeFetch(input, init) {
  const url = new URL(String(input), "https://space.invalid");
  const method = init?.method ?? "GET";
  const path = url.pathname.replace(/\/inbox\/[0-9a-f]{8}$/, "/inbox/{item_id}").replace("/schedules/sample%20check/", "/schedules/{job_id}/")
    .replace("/xo-projects/sample/", "/xo-projects/{project_id}/");
  assert.ok(snapshot.paths[path]?.includes(method), `${method} ${path} must be in OpenAPI`);
  const status = url.searchParams.get("status");
  const key = `${method} ${path}${path === "/api/inbox" && method === "GET" ? `?status=${status}` : ""}`;
  const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
  requests.push(key);
  if (body) bodies.push(body);
  const reply = replies.get(key);
  assert.ok(reply, `no answer for ${key}`);
  return Response.json(reply(body));
}

const store = () => createInboxStore({ api: inboxApis, signal: new AbortController().signal, announce() {},
  failure: (_error, words) => words, now: () => NOW });

test.beforeEach(() => { requests = []; bodies = []; globalThis.fetch = fakeFetch; });
test.afterEach(() => { globalThis.fetch = realFetch; });

test("the badge reads the items and the command jobs, never the connectors, and counts what needs you", async () => {
  const inbox = store();
  await inbox.readBadge();
  assert.deepEqual(requests, ["GET /api/inbox?status=open", "GET /api/schedules", "GET /api/schedules/{job_id}/runs"]);
  assert.equal(inbox.state.failed, "");
  const ids = inbox.entries("open").map((e) => e.id);
  assert.ok(!ids.includes(session.id), "a session starting is noise");
  assert.deepEqual(ids.toSorted(), [fetched.id, broken.id, issue.id, "job:sample check"].toSorted());
  assert.equal(badgeCount(inbox.entries("open")), 4, "two sharing items, the issue and a job that failed twice in a row");
});

test("Check now reads the connectors and the Done list too, and a broken one joins Needs you", async () => {
  const inbox = store();
  await inbox.check(true);
  for (const path of ["/connectors/github/status", "/connectors/vercel/status", "/connectors/gdrive/remotes", "/connectors/onedrive/remotes",
    "/connectors/composio/toolkits", "/inbox?status=done"]) assert.ok(requests.some((r) => r.endsWith(path)), path);
  const reconnect = inbox.entries("open").filter((e) => e.action?.kind === "reconnect").map((e) => e.title);
  assert.deepEqual(reconnect.toSorted(), ["GitHub needs signing in again", "Gmail needs signing in again",
    "Google Drive account “work” isn't signed in"].toSorted());
  assert.deepEqual(inbox.entries("done").map((e) => e.id), [old.id]);
});

test("Check again asks Sharing, then marks that one item done", async () => {
  const inbox = store();
  await inbox.check(true);
  requests = []; bodies = [];
  await inbox.recheck(broken.id);
  assert.deepEqual(requests, ["POST /api/project-sharing/check", "PATCH /api/inbox/{item_id}"]);
  assert.deepEqual(bodies, [{}, { status: "done" }]);
  assert.ok(!inbox.entries("open").some((e) => e.id === broken.id));
  assert.equal(inbox.entries("done")[0].id, broken.id);
});

test("Apply applies the project's commits, then marks the item done", async () => {
  const inbox = store();
  await inbox.readBadge();
  requests = [];
  await inbox.apply(fetched.id, "sample");
  assert.deepEqual(requests, ["POST /api/xo-projects/{project_id}/apply", "PATCH /api/inbox/{item_id}"]);
});

test("Mark all done sends one PATCH with the stored ids under the filter; computed rows stay", async () => {
  const inbox = store();
  await inbox.check(true);
  requests = []; bodies = [];
  const ids = markable(inbox.entries("open"), "all");
  await inbox.doneAll(ids);
  assert.deepEqual(requests, ["PATCH /api/inbox"]);
  assert.deepEqual(bodies, [{ ids, status: "done" }]);
  assert.deepEqual(ids.toSorted(), [fetched.id, broken.id, issue.id].toSorted());
  assert.ok(inbox.entries("open").every((e) => !e.stored), "only broken connectors and the failing job are left");
});

test("Remove deletes a done item", async () => {
  const inbox = store();
  await inbox.check(true);
  requests = [];
  await inbox.remove(old.id);
  assert.deepEqual(requests, ["DELETE /api/inbox/{item_id}"]);
  assert.deepEqual(inbox.entries("done"), []);
});
