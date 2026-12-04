// @ts-check

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { api } from "../../../core/platform/api.js";
import { coworkerUpdatesApi } from "../../../core/platform/coworker-updates-response.js";

/** @type {{ paths: Record<string, string[]> }} */
const snapshot = JSON.parse(readFileSync(new URL("../../../core/platform/tests/fixtures/openapi-routes.json", import.meta.url), "utf8"));
const session = "account-session";
const code = { user_code: "ABCD-EFGH", verification_uri: "https://github.com/login/device" };
const github = "/api/connectors/github";
const updates = "/api/coworker/updates";
const branches = { space_branch: "main", coworker_branch: "main" };
const repo = { branch: "main", installed: { branch: null, commit: null }, latest: "abcdef", update_available: true, branches: ["main"] };
const replies = new Map([
  [github + "/status", { status: "needs_auth" }],
  [github + "/cli/start", { session_id: session, ...code, expires_in: 900 }],
  [github + "/cli/poll", { status: "pending", ...code }],
  [github + "/cli/cancel", { status: "cancelled" }],
  [github + "/disconnect", { status: "needs_auth" }],
  ["/api/chat/active", { turns: [] }],
  [updates + "/status", { space: repo, coworker: repo, update_available: true, running: false }],
  [updates + "/apply", { run_id: "run-1" }],
  [updates + "/runs/latest", { run_id: "run-1", phase: "starting", message: "Starting the update", at: null }],
]);
/** @type {[string, string, () => Promise<unknown>, boolean?][]} */
const routes = [
  ["GET", "/api/connectors/github/status", () => api.githubStatus()],
  ["POST", "/api/connectors/github/cli/start", () => api.githubConnect(true)],
  ["POST", "/api/connectors/github/cli/poll", () => api.githubConnectPoll(session)],
  ["POST", "/api/connectors/github/cli/cancel", () => api.githubConnectCancel(session)],
  ["POST", "/api/connectors/github/disconnect", () => api.githubDisconnect()],
  ["GET", "/api/chat/active", () => api.active()],
  ["GET", updates + "/status", () => coworkerUpdatesApi.status(branches)],
  ["POST", updates + "/apply", () => coworkerUpdatesApi.apply(branches)],
  ["GET", updates + "/runs/latest", () => coworkerUpdatesApi.latest()],
];

for (const [method, path, call, optional] of routes) {
  const seen = [];
  globalThis.fetch = async (url, options) => {
    seen.push([options?.method ?? "GET", new URL(String(url), "http://local/").pathname]);
    if (optional) return Response.json({ detail: "Not Found" }, { status: 404 });
    if (method === "POST" && !replies.has(path)) {
      return new Response('data: {"type":"session","session_id":"account-session"}\n\n');
    }
    assert.ok(replies.has(path), path);
    return Response.json(replies.get(path));
  };
  assert.equal(snapshot.paths[path]?.includes(method) ?? false, !optional, `${method} ${path} in OpenAPI`);
  if (optional) await assert.rejects(call(), { status: 404 });
  else await call();
  assert.deepEqual(seen, [[method, path]]);
}
