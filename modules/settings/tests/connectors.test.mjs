// Settings › Connectors: each service's row and app's tile says its state in words and offers what that state allows.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createScope } from "../../../core/kernel/scope.js";
import { SETTINGS } from "../../../shell/overlays.js";
import { createAccounts } from "../../settings/accounts.js";
import { dom, settle } from "../../../tests/lib/dom.mjs";

const fixtures = JSON.parse(readFileSync(new URL("../../../core/platform/tests/fixtures/connector-responses.json", import.meta.url), "utf8"));
const apps = JSON.parse(readFileSync(new URL("../../../core/platform/tests/fixtures/composio-responses.json", import.meta.url), "utf8"));
let passed = 0;
const t = async (name, fn) => {
  try { await fn(); passed++; console.log("  ok  " + name); } catch (e) { console.error("  FAIL " + name + "\n" + e.stack); process.exitCode = 1; }
};

/** A Settings page whose server answers from `routes` ("METHOD path" → body, or a function of the request body). */
async function page(routes) {
  const { document } = await dom(SETTINGS);
  const proto = Object.getPrototypeOf(document.createElement("dialog"));
  proto.showModal = function () { this.setAttribute("open", ""); };
  proto.close = function () { this.removeAttribute("open"); };
  const opened = [];
  globalThis.window.open = () => {
    const popup = { opener: {}, url: "", closed: false, location: { replace: (url) => { popup.url = url; } }, close() { popup.closed = true; } };
    opened.push(popup);
    return routes.blocked ? null : popup;
  };
  const timers = new Map();
  let timerId = 0;
  const scope = createScope({ timers: {
    setInterval, clearInterval,
    setTimeout(callback) { timers.set(++timerId, callback); return timerId; },
    clearTimeout(id) { timers.delete(id); },
  } });
  const sent = [];
  globalThis.fetch = async (url, init = {}) => {
    const path = new URL(String(url), "http://local/").pathname.replace(/^\/api/, "");
    const key = `${init.method || "GET"} ${path}`;
    const body = init.body ? JSON.parse(String(init.body)) : null;
    sent.push([key, body]);
    const reply = routes[key];
    if (reply === undefined) return Response.json({ detail: "Not Found" }, { status: 404 });
    const value = typeof reply === "function" ? reply(body) : reply;
    return value instanceof Response ? value : value === null ? new Response(null, { status: 204 }) : Response.json(value);
  };
  const notices = [];
  const accounts = createAccounts({ announce: (text) => notices.push(text), scope });
  accounts.open();
  await settle();
  const row = (who) => document.querySelector(`[data-key="acct:${who}"]`);
  const buttons = (who) => [...row(who).querySelectorAll(":scope > .acct-top [data-conn]")].map((b) => b.textContent);
  const line = (who) => row(who).querySelector(".acct-s").textContent;
  const click = async (sel) => { document.querySelector(sel).click(); await settle(); };
  const submit = async (form, value) => {
    const f = document.querySelector(`[data-conn-form="${form}"]`);
    f.querySelector("input").value = value;
    f.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
    await settle();
  };
  const tick = async () => {
    const [id, callback] = timers.entries().next().value;
    timers.delete(id);
    callback();
    await settle();
  };
  const tile = (id) => document.querySelector(`[data-key="app:${id}"]`);
  return { document, row, buttons, line, click, submit, tick, timers, sent, notices, accounts, tile, opened };
}

const out = { status: "needs_auth" };
const base = {
  "GET /connectors/github/status": out,
  "GET /connectors/vercel/status": out,
  "GET /connectors/magicpath/status": { skill_installed: false, cli_installed: false, cli_version: null, logged_in: false, user: null },
  "GET /connectors/gdrive/remotes": { remotes: [] },
  "GET /connectors/onedrive/remotes": { remotes: [] },
  "GET /connectors/composio/toolkits": apps.toolkits,
};
const noKey = {
  ...apps.toolkits, key_configured: false, key_source: null,
  toolkits: apps.toolkits.toolkits.map((kit) => ({ ...kit, status: "NEEDS_KEY", connected_account_id: null, account_count: 0 })),
};
const tileText = (p, id) => p.tile(id).querySelector(".rt-sub").textContent;
const tileButtons = (p, id) => [...p.tile(id).querySelectorAll("[data-conn]")].map((b) => b.textContent);

await t("Vercel signed out: Paste a token and Sign in; signed in: who, and Sign out after asking", async () => {
  const p = await page(base);
  assert.match(p.line("vercel"), /^Not connected\./);
  assert.deepEqual(p.buttons("vercel"), ["Paste a token", "Sign in"]);
  const q = await page({ ...base, "GET /connectors/vercel/status": fixtures.vercel, "POST /connectors/vercel/disconnect": out });
  assert.equal(q.line("vercel"), "Connected as Sample User. Agents deploy previews with it.");
  assert.deepEqual(q.buttons("vercel"), ["Sign out"]);
  await q.click('[data-conn="vercel:out"]');
  assert.match(q.row("vercel").querySelector(".acct-q").textContent, /^Sign out of Vercel\?/);
  assert.ok(!q.sent.some(([key]) => key === "POST /connectors/vercel/disconnect"), "nothing is sent before the answer");
  await q.click('[data-conn="vercel:out-yes"]');
  assert.match(q.line("vercel"), /^Not connected\./);
});

await t("Vercel: a pasted token is sent once and the row says who it connected", async () => {
  const p = await page({ ...base, "POST /connectors/vercel/token": fixtures.vercel });
  await p.click('[data-conn="vercel:token"]');
  assert.equal(p.document.querySelector("#vercel-token").type, "password");
  await p.submit("vercel:token", "  sample-token  ");
  assert.deepEqual(p.sent.filter(([key]) => key.startsWith("POST")), [["POST /connectors/vercel/token", { token: "sample-token" }]]);
  assert.match(p.line("vercel"), /^Connected as Sample User/);
  assert.equal(p.document.querySelector('[data-conn-form="vercel:token"]'), null);
});

await t("Vercel: a refused token says why in the server's words and keeps the form", async () => {
  const p = await page({ ...base, "POST /connectors/vercel/token": Response.json({ detail: "Token is invalid." }, { status: 422 }) });
  await p.click('[data-conn="vercel:token"]');
  await p.submit("vercel:token", "bad");
  assert.equal(p.row("vercel").querySelector(".set-err").textContent, "Token is invalid.");
  assert.ok(p.document.querySelector('[data-conn-form="vercel:token"]'));
});

await t("Drive with no accounts: Not connected, Add account", async () => {
  const p = await page(base);
  assert.equal(p.line("gdrive"), "Not connected.");
  assert.deepEqual(p.buttons("gdrive"), ["Add account"]);
  assert.equal(p.line("onedrive"), "Not connected.");
});

await t("Drive with two accounts: names them, and Manage removes one after asking", async () => {
  const p = await page({ ...base, "GET /connectors/gdrive/remotes": fixtures.driveRemotes, "DELETE /connectors/gdrive/remotes/work": null });
  assert.equal(p.line("gdrive"), "2 accounts: work, personal. Agents read and write files through them.");
  assert.deepEqual(p.buttons("gdrive"), ["Manage", "Add account"]);
  await p.click('[data-conn="gdrive:manage"]');
  assert.deepEqual([...p.row("gdrive").querySelectorAll(".acct-item b")].map((b) => b.textContent), ["work", "personal"]);
  await p.click('[data-conn="gdrive:remove"][data-name="work"]');
  assert.match(p.row("gdrive").querySelector(".acct-q").textContent, /^Remove work\? .*stay in Google Drive\.$/);
  assert.ok(!p.sent.some(([key]) => key.startsWith("DELETE")));
  await p.click('[data-conn="gdrive:remove-yes"][data-name="work"]');
  assert.ok(p.sent.some(([key]) => key === "DELETE /connectors/gdrive/remotes/work"));
  assert.ok(p.notices.includes("work removed from Google Drive."));
});

await t("Drive Add account: name, then the sign-in link and the address it ended on, then the account", async () => {
  let remotes = { remotes: [] };
  let session = { status: "pending" };
  const p = await page({
    ...base,
    "GET /connectors/onedrive/remotes": () => remotes,
    "POST /connectors/onedrive/remotes": Response.json({ session_id: "s1", status: "pending" }, { status: 202 }),
    "GET /connectors/onedrive/sessions/s1": () => session,
    "POST /connectors/onedrive/sessions/s1/submit": { ok: true },
  });
  await p.click('[data-conn="onedrive:add"]');
  await p.submit("onedrive:name", "work");
  assert.deepEqual(p.sent.find(([key]) => key === "POST /connectors/onedrive/remotes")[1], { name: "work" });
  assert.match(p.row("onedrive").textContent, /Getting a sign-in link from Microsoft/);
  session = fixtures.driveSession;
  await p.tick();
  const link = p.document.querySelector('[data-conn-link="onedrive"]');
  assert.equal(link.getAttribute("href"), fixtures.driveSession.auth_url);
  assert.equal(link.getAttribute("rel"), "noopener noreferrer");
  await p.submit("onedrive:finish", "http://127.0.0.1:53682/?code=sample");
  assert.deepEqual(p.sent.find(([key]) => key.endsWith("/s1/submit"))[1], { code: "http://127.0.0.1:53682/?code=sample" });
  assert.match(p.row("onedrive").textContent, /Finishing the Microsoft sign-in/);
  session = { status: "completed", remote_name: "work" };
  remotes = { remotes: [{ name: "work", type: "onedrive", complete: true }] };
  await p.tick();
  assert.equal(p.line("onedrive"), "1 account: work. Agents read and write files through it.");
  assert.ok(p.notices.includes("OneDrive account work added."));
  assert.equal(p.timers.size, 0, "nothing polls once it's done");
});

await t("Drive: a sign-in that failed says so without quoting the server", async () => {
  const p = await page({
    ...base,
    "POST /connectors/gdrive/remotes": { session_id: "s2", status: "pending" },
    "GET /connectors/gdrive/sessions/s2": { status: "failed", error: "rclone: token sample-secret refused" },
  });
  await p.click('[data-conn="gdrive:add"]');
  await p.submit("gdrive:name", "work");
  await p.tick();
  assert.equal(p.row("gdrive").querySelector(".set-err").textContent, "Google Drive didn't connect. Try again.");
  assert.doesNotMatch(p.row("gdrive").textContent, /sample-secret/);
});

await t("rclone missing: the drive row says so and offers Check again", async () => {
  const p = await page({ ...base, "GET /connectors/gdrive/remotes": Response.json({ detail: "rclone is not installed." }, { status: 503 }) });
  assert.deepEqual(p.buttons("gdrive"), ["Check again"]);
  assert.equal(p.row("gdrive").querySelector(".acct-s").className, "acct-s t-bad");
});

await t("No Composio key: the key row asks for one, and every app is dimmed with Connect turned off", async () => {
  const p = await page({ ...base, "GET /connectors/composio/toolkits": noKey });
  assert.equal(p.line("composio"), "Not set. Add your Composio API key to connect the apps below.");
  assert.equal(p.row("composio").querySelector(".acct-s").className, "acct-s t-warn");
  assert.deepEqual(p.buttons("composio"), ["Add key"]);
  assert.match(p.document.querySelector(".apps-note").textContent, /once a Composio key is saved/);
  const tiles = [...p.document.querySelectorAll(".app-tile")];
  assert.equal(tiles.length, 3);
  for (const tile of tiles) {
    assert.equal(tile.getAttribute("aria-disabled"), "true");
    const connect = tile.querySelector('[data-conn="composio:connect"]');
    assert.ok(connect.hasAttribute("disabled"));
    assert.equal(connect.getAttribute("aria-disabled"), "true");
  }
  assert.equal(tileText(p, "gmail"), "Email and inbox");
});

await t("A saved key: Replace and Remove; a connected app On or Off here, an unconnected one its words and Connect", async () => {
  const p = await page(base);
  assert.equal(p.line("composio"), "Saved on this machine.");
  assert.deepEqual(p.buttons("composio"), ["Replace", "Remove"]);
  assert.equal(p.document.querySelector(".apps-note"), null);
  assert.equal(p.tile("gmail").getAttribute("aria-disabled"), null);
  assert.equal(tileText(p, "gmail"), "On here · 1 account");
  assert.deepEqual(tileButtons(p, "gmail"), ["Actions"]);
  assert.equal(tileText(p, "notion"), "Off here · Connected on your Composio account, not used in this Space");
  assert.deepEqual(tileButtons(p, "notion"), ["Turn on here"]);
  assert.equal(tileText(p, "slack"), "Channels and team messages");
  assert.deepEqual(tileButtons(p, "slack"), ["Connect"]);
  assert.match(p.tile("gmail").querySelector(".apm").className, /apm-gmail/);
});

await t("A key the server's environment sets: no Replace or Remove", async () => {
  const p = await page({ ...base, "GET /connectors/composio/toolkits": { ...apps.toolkits, key_source: "env" } });
  assert.equal(p.line("composio"), "Set by the server’s environment.");
  assert.deepEqual(p.buttons("composio"), []);
});

await t("Add key sends the key once and reads the apps again; Remove asks first", async () => {
  let toolkits = noKey;
  const p = await page({
    ...base,
    "GET /connectors/composio/toolkits": () => toolkits,
    "PUT /connectors/composio/api-key": () => { toolkits = apps.toolkits; return { key_configured: true, key_source: "file" }; },
    "DELETE /connectors/composio/api-key": () => { toolkits = noKey; return { key_configured: false, key_source: null }; },
  });
  await p.click('[data-conn="composio:add"]');
  assert.equal(p.document.querySelector("#composio-key").type, "password");
  await p.submit("composio:key", " sample-key ");
  assert.deepEqual(p.sent.find(([key]) => key === "PUT /connectors/composio/api-key")[1], { api_key: "sample-key" });
  assert.equal(p.line("composio"), "Saved on this machine.");
  assert.ok(p.notices.includes("Composio key saved."));
  await p.click('[data-conn="composio:remove"]');
  assert.match(p.row("composio").querySelector(".acct-q").textContent, /^Remove the Composio key\?/);
  assert.ok(!p.sent.some(([key]) => key.startsWith("DELETE")));
  await p.click('[data-conn="composio:remove-yes"]');
  assert.equal(p.line("composio"), "Not set. Add your Composio API key to connect the apps below.");
});

await t("Connect opens Composio's page, asks until it says, then reads the apps again", async () => {
  let toolkits = apps.toolkits;
  let status = { status: "INITIATED" };
  const p = await page({
    ...base,
    "GET /connectors/composio/toolkits": () => toolkits,
    "POST /connectors/composio/slack/connect": { ...apps.connect },
    "GET /connectors/composio/slack/status": () => status,
  });
  await p.click('[data-conn="composio:connect"][data-name="slack"]');
  assert.deepEqual(p.sent.find(([key]) => key.endsWith("/slack/connect"))[1], { auth_scheme: "OAUTH2" });
  assert.equal(p.opened.length, 1);
  assert.equal(p.opened[0].opener, null, "Composio's page can't reach back into XO");
  assert.equal(p.opened[0].url, apps.connect.auth_url);
  assert.match(tileText(p, "slack"), /Waiting for Slack/);
  await p.tick();
  assert.match(tileText(p, "slack"), /Waiting for Slack/);
  status = { status: "ACTIVE", connected_account_id: "ca_sample3" };
  toolkits = { ...apps.toolkits, toolkits: apps.toolkits.toolkits.map((kit) => (kit.id === "slack"
    ? { ...kit, status: "ACTIVE", account_count: 1, workspace_enabled: true } : kit)) };
  await p.tick();
  assert.equal(tileText(p, "slack"), "On here · 1 account");
  assert.ok(p.notices.includes("Slack connected."));
  assert.equal(p.timers.size, 0);
});

await t("Connect with the window blocked: the tile offers the link instead", async () => {
  const p = await page({ ...base, blocked: true, "POST /connectors/composio/slack/connect": apps.connect,
    "GET /connectors/composio/slack/status": { status: "FAILED" } });
  await p.click('[data-conn="composio:connect"][data-name="slack"]');
  const link = p.tile("slack").querySelector("[data-conn-link]");
  assert.equal(link.getAttribute("href"), apps.connect.auth_url);
  await p.tick();
  assert.equal(p.tile("slack").querySelector(".set-err").textContent, "Slack didn't connect. Try again.");
  assert.deepEqual(tileButtons(p, "slack"), ["Connect"]);
});

await t("Turn on here uses the app in this Space", async () => {
  const p = await page({ ...base, "PUT /connectors/composio/notion/scope": { toolkit: "notion", workspace_enabled: true, pinned_account_ids: [] } });
  await p.click('[data-conn="composio:on"][data-name="notion"]');
  assert.deepEqual(p.sent.find(([key]) => key.endsWith("/notion/scope"))[1], { enabled: true });
  assert.ok(p.notices.includes("Notion is on here."));
});

await t("A connected app's dialog: its scope, its accounts and the actions agents may use", async () => {
  const p = await page({
    ...base,
    "GET /connectors/composio/gmail/accounts": apps.accounts,
    "GET /connectors/composio/gmail/tools": apps.tools,
    "PUT /connectors/composio/gmail/scope": { ...apps.scope, workspace_enabled: false },
    "PUT /connectors/composio/gmail/prefs": { actions: { GMAIL_FETCH_EMAILS: true } },
    "POST /connectors/composio/gmail/accounts/ca_sample1/unlink": { ...apps.scope, pinned_account_ids: [] },
  });
  await p.click('[data-conn="composio:open"][data-name="gmail"]');
  const dialog = p.document.querySelector("dialog.app-dlg");
  assert.ok(dialog.hasAttribute("open"));
  assert.equal(dialog.querySelector("h2").textContent, "Gmail");
  assert.equal(dialog.querySelector('[data-app="here"]').getAttribute("aria-checked"), "true");
  assert.match(dialog.querySelector(".app-dlg-list").textContent, /ca_sample1Used here/);
  assert.match(dialog.textContent, /1 of 2 actions allowed\./);
  const fetch = dialog.querySelector('[data-app-act="GMAIL_FETCH_EMAILS"]');
  fetch.checked = true;
  fetch.dispatchEvent(new window.Event("change", { bubbles: true }));
  await settle();
  assert.deepEqual(p.sent.find(([key]) => key.endsWith("/gmail/prefs"))[1], { actions: { GMAIL_FETCH_EMAILS: true } });
  assert.match(dialog.textContent, /2 of 2 actions allowed\./);
  dialog.querySelector('[data-app="here"]').click();
  await settle();
  assert.deepEqual(p.sent.find(([key]) => key.endsWith("/gmail/scope"))[1], { enabled: false });
  assert.equal(dialog.querySelector('[data-app="here"]').getAttribute("aria-checked"), "false");
  dialog.querySelector('[data-app="unlink"]').click();
  await settle();
  assert.ok(p.sent.some(([key]) => key === "POST /connectors/composio/gmail/accounts/ca_sample1/unlink"));
  dialog.querySelector('[data-app="close"]').click();
  assert.ok(!dialog.hasAttribute("open"));
});

console.log(`${passed} passed`);
