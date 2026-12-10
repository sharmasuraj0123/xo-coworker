// Settings › Connectors: each service's row says its state in words and offers what that state allows.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createScope } from "../../../core/kernel/scope.js";
import { SETTINGS } from "../../../shell/overlays.js";
import { createAccounts } from "../../settings/accounts.js";
import { dom, settle } from "../../../tests/lib/dom.mjs";

const fixtures = JSON.parse(readFileSync(new URL("../../../core/platform/tests/fixtures/connector-responses.json", import.meta.url), "utf8"));
let passed = 0;
const t = async (name, fn) => {
  try { await fn(); passed++; console.log("  ok  " + name); } catch (e) { console.error("  FAIL " + name + "\n" + e.stack); process.exitCode = 1; }
};

/** A Settings page whose server answers from `routes` ("METHOD path" → body, or a function of the request body). */
async function page(routes) {
  const { document } = await dom(SETTINGS);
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
  return { document, row, buttons, line, click, submit, tick, timers, sent, notices, accounts };
}

const out = { status: "needs_auth" };
const base = {
  "GET /connectors/github/status": out,
  "GET /connectors/vercel/status": out,
  "GET /connectors/magicpath/status": { skill_installed: false, cli_installed: false, cli_version: null, logged_in: false, user: null },
  "GET /connectors/gdrive/remotes": { remotes: [] },
  "GET /connectors/onedrive/remotes": { remotes: [] },
};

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

console.log(`${passed} passed`);
