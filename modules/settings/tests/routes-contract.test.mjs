// @ts-check

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { api } from "../../../core/platform/api.js";
import { composioApi } from "../../../core/platform/composio-response.js";
import { driveApi, magicPathApi, vercelApi } from "../../../core/platform/connector-response.js";
import { coworkerUpdatesApi } from "../../../core/platform/coworker-updates-response.js";
import { doctorApi } from "../../../core/platform/doctor-response.js";
import { runtimeConfigApi } from "../../../core/platform/runtime-config-response.js";
import { secretsApi } from "../../../core/platform/secrets-response.js";
import { spaceServerApi } from "../../../core/platform/space-server-response.js";
import { spaceSetupApi } from "../../../core/platform/space-setup-response.js";

/** @type {{ paths: Record<string, string[]> }} */
const snapshot = JSON.parse(readFileSync(new URL("../../../core/platform/tests/fixtures/openapi-routes.json", import.meta.url), "utf8"));
const fixtures = JSON.parse(readFileSync(new URL("../../../core/platform/tests/fixtures/connector-responses.json", import.meta.url), "utf8"));
const setup = JSON.parse(readFileSync(new URL("../../../core/platform/tests/fixtures/space-setup.json", import.meta.url), "utf8"));
const config = JSON.parse(readFileSync(new URL("../../../core/platform/tests/fixtures/runtime-config.json", import.meta.url), "utf8"));
const apps = JSON.parse(readFileSync(new URL("../../../core/platform/tests/fixtures/composio-responses.json", import.meta.url), "utf8"));
const composio = "/api/connectors/composio";
const session = "account-session";
const code = { user_code: "ABCD-EFGH", verification_uri: "https://github.com/login/device" };
const github = "/api/connectors/github";
const updates = "/api/coworker/updates";
const branches = { space_branch: "main", coworker_branch: "main" };
const repo = { branch: "main", latest: "abcdef", changed_files: 2, update_available: true, branches: ["main"] };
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
  ["/api/space/server/status", { status: "on", instance_id: "1765353120000000000", restart_mode: "managed" }],
  ["/api/runtime-config/restart", { ok: true, restarting: true, mode: "managed", instance_id: "1765353120000000000" }],
  ["/api/space/setup/status", setup],
  ["/api/runtime-config", config],
  ["/api/runtime-config/roots", { ok: true, saved: config.roots.configured, status: config }],
  ["/api/secrets", { items: [{ key: "SAMPLE_KEY", is_set: true, preview: "••••••" }], total: 1 }],
  ["PATCH /api/secrets/SAMPLE_KEY", { key: "SAMPLE_KEY", is_set: true, preview: "••••••" }],
  ["DELETE /api/secrets/SAMPLE_KEY", { key: "SAMPLE_KEY", deleted: true }],
  ["/api/doctor", { checked_at: "2026-12-10T10:41:00Z", level: "OK", checks: [] }],
  ["/api/doctor/runtime-leftovers/k1/move-aside", { moved: true, key: "k1", to: "~/state/quarantine/k1" }],
  ...connectorReplies(),
]);
/** Each service's replies, keyed by method too where two share a path. */
function connectorReplies() {
  const vercel = "/api/connectors/vercel", magicpath = "/api/connectors/magicpath";
  const drives = ["gdrive", "onedrive"].flatMap((kind) => {
    const base = `/api/connectors/${kind}`;
    return [
      [`GET ${base}/remotes`, fixtures.driveRemotes],
      [`POST ${base}/remotes`, { session_id: "s1", status: "pending" }],
      [`${base}/sessions/s1`, fixtures.driveSession],
      [`${base}/sessions/s1/submit`, { ok: true }],
      [`${base}/sessions/s1/cancel`, { ok: true }],
      [`${base}/remotes/work`, null],
    ];
  });
  return [
    [vercel + "/status", fixtures.vercel],
    [vercel + "/token", fixtures.vercel],
    [vercel + "/oauth/start", fixtures.vercelSignIn],
    [vercel + "/oauth/exchange", fixtures.vercel],
    [vercel + "/disconnect", { status: "needs_auth" }],
    [magicpath + "/status", fixtures.magicpath],
    [magicpath + "/setup", { ok: true, skill: {}, cli: {}, summary: "Installed." }],
    [magicpath + "/login", { login_url: "https://magicpath.example/login", port: 0, cli_installed: true, instructions: "" }],
    [magicpath + "/logout", { ok: true, logged_in: false }],
    ...drives,
    [composio + "/toolkits", apps.toolkits],
    [composio + "/api-key", { key_configured: true, key_source: "file" }],
    [composio + "/gmail/connect", apps.connect],
    [composio + "/gmail/status", { status: "ACTIVE", connected_account_id: "ca_sample1" }],
    [composio + "/gmail/accounts", apps.accounts],
    [composio + "/gmail/accounts/ca_sample1/unlink", apps.scope],
    [composio + "/gmail/scope", apps.scope],
    [composio + "/gmail/tools", apps.tools],
    [composio + "/gmail/prefs", { actions: {} }],
  ];
}
/** serve.py sends Space's reads outside /api on without the prefix; the move takes any key. @param {string} path */
const upstream = (path) => path
  .replace(/^\/api\/space\//, "/space/").replace(/\/runtime-leftovers\/k1\//, "/runtime-leftovers/{key}/")
  .replace(/\/secrets\/SAMPLE_KEY$/, "/secrets/{key}")
  .replace(/\/remotes\/work$/, "/remotes/{name}").replace(/\/sessions\/s1(\/|$)/, "/sessions/{session_id}$1")
  .replace(/\/composio\/gmail\//, "/composio/{toolkit}/").replace(/\/accounts\/ca_sample1\//, "/accounts/{connected_account_id}/");
/** @param {"gdrive" | "onedrive"} kind @returns {[string, string, () => Promise<unknown>][]} */
function driveRoutes(kind) {
  const drive = driveApi(kind), base = `/api/connectors/${kind}`;
  return [
    ["GET", base + "/remotes", () => drive.remotes()],
    ["POST", base + "/remotes", () => drive.add("work")],
    ["GET", base + "/sessions/s1", () => drive.session("s1")],
    ["POST", base + "/sessions/s1/submit", () => drive.submit("s1", "sample-code")],
    ["POST", base + "/sessions/s1/cancel", () => drive.cancel("s1")],
    ["DELETE", base + "/remotes/work", () => drive.remove("work")],
  ];
}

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
  ["GET", "/api/space/server/status", () => spaceServerApi.status()],
  ["POST", "/api/runtime-config/restart", () => spaceServerApi.restart()],
  ["GET", "/api/space/setup/status", () => spaceSetupApi.status()],
  ["GET", "/api/runtime-config", () => runtimeConfigApi.read()],
  ["PUT", "/api/runtime-config/roots", () => runtimeConfigApi.saveRoots(config.roots.configured)],
  ["GET", "/api/secrets", () => secretsApi.list()],
  ["PATCH", "/api/secrets/SAMPLE_KEY", () => secretsApi.set("SAMPLE_KEY", "sample-value")],
  ["DELETE", "/api/secrets/SAMPLE_KEY", () => secretsApi.remove("SAMPLE_KEY")],
  ["GET", "/api/doctor", () => doctorApi.report()],
  ["POST", "/api/doctor/runtime-leftovers/k1/move-aside", () => doctorApi.moveAside("k1")],
  ["GET", "/api/connectors/vercel/status", () => vercelApi.status()],
  ["POST", "/api/connectors/vercel/token", () => vercelApi.saveToken("sample-token")],
  ["GET", "/api/connectors/vercel/oauth/start", () => vercelApi.signIn()],
  ["POST", "/api/connectors/vercel/oauth/exchange", () => vercelApi.finish("http://127.0.0.1:5002/callback?code=c")],
  ["POST", "/api/connectors/vercel/disconnect", () => vercelApi.signOut()],
  ["GET", "/api/connectors/magicpath/status", () => magicPathApi.status()],
  ["POST", "/api/connectors/magicpath/setup", () => magicPathApi.setup()],
  ["POST", "/api/connectors/magicpath/login", () => magicPathApi.signIn()],
  ["POST", "/api/connectors/magicpath/logout", () => magicPathApi.signOut()],
  ...driveRoutes("gdrive"),
  ...driveRoutes("onedrive"),
  ["GET", composio + "/toolkits", () => composioApi.toolkits()],
  ["PUT", composio + "/api-key", () => composioApi.saveKey("sample-key")],
  ["DELETE", composio + "/api-key", () => composioApi.removeKey()],
  ["POST", composio + "/gmail/connect", () => composioApi.connect("gmail", "OAUTH2")],
  ["GET", composio + "/gmail/status", () => composioApi.connectStatus("gmail", "cr_sample")],
  ["GET", composio + "/gmail/accounts", () => composioApi.accounts("gmail")],
  ["POST", composio + "/gmail/accounts/ca_sample1/unlink", () => composioApi.unlink("gmail", "ca_sample1")],
  ["PUT", composio + "/gmail/scope", () => composioApi.useHere("gmail", true)],
  ["GET", composio + "/gmail/tools", () => composioApi.tools("gmail")],
  ["PUT", composio + "/gmail/prefs", () => composioApi.allow("gmail", {})],
];

for (const [method, path, call, optional] of routes) {
  const seen = [];
  globalThis.fetch = async (url, options) => {
    seen.push([options?.method ?? "GET", new URL(String(url), "http://local/").pathname]);
    if (optional) return Response.json({ detail: "Not Found" }, { status: 404 });
    const key = replies.has(`${method} ${path}`) ? `${method} ${path}` : path;
    if (method === "POST" && !replies.has(key)) {
      return new Response('data: {"type":"session","session_id":"account-session"}\n\n');
    }
    assert.ok(replies.has(key), path);
    return replies.get(key) === null ? new Response(null, { status: 204 }) : Response.json(replies.get(key));
  };
  assert.equal(snapshot.paths[upstream(path)]?.includes(method) ?? false, !optional, `${method} ${upstream(path)} in OpenAPI`);
  if (optional) await assert.rejects(call(), { status: 404 });
  else await call();
  assert.deepEqual(seen, [[method, path]]);
}
