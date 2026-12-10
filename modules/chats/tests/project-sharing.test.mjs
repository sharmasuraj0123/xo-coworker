// @ts-check

// Project settings › Sharing and › Project: what a shared and an unshared project show, Apply, Revoke, Share, and removal's gates.
import assert from "node:assert/strict";
import { dom } from "../../../tests/lib/dom.mjs";

const { window, document } = await dom('<div id="iq-pop" hidden></div>');
const g = /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (globalThis));
g.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
g.HTMLInputElement = window.HTMLInputElement;
g.HTMLTextAreaElement = window.HTMLTextAreaElement;
const dialog = Object.getPrototypeOf(document.createElement("dialog"));
if (!dialog.showModal) {
  dialog.showModal = function () { this.open = true; };
  dialog.close = function () { if (!this.open) return; this.open = false; this.dispatchEvent(new window.Event("close")); };
}

const repo = "github.com/example-org/work";
const own = "space-own";
let refreshed = 0;
const world = {
  state: { runtimes: [], router: { mode: "agent" }, policy: { effective: {} }, chatPolicy: {} },
  project: () => null, thread: () => null,
  act: { loadChatPolicy() {}, refresh() { refreshed++; }, fetchThread: async () => null, setPolicy: async () => null },
};

/** What the fake server answers; each test sets what it needs. */
const server = {
  statusFails: false,
  shared: true,
  behind: 1,
  /** @type {object} */
  removal: {},
};
const commit = (/** @type {string} */ subject) => ({ hash: "a".repeat(40), subject, author: "Sample Person", date: "2026-12-01T09:30:00Z" });
const blank = { removable: [], blocking: [] };
/** @type {{ method: string, path: string, body: unknown }[]} */
let calls = [];

g.fetch = async (/** @type {string} */ url, /** @type {RequestInit | undefined} */ options) => {
  const method = options?.method ?? "GET", path = String(url).replace(/^\/?api\//, "/");
  calls.push({ method, path, body: options?.body ? JSON.parse(String(options.body)) : null });
  if (path === "/project-sharing/status") {
    if (server.statusFails) return Response.json({ detail: { code: "relay_down", message: "The relay isn't answering." } }, { status: 502 });
    return Response.json({ enabled: true, reason: null, cadence: "running", last_poll_at: "2026-12-01T10:00:00Z", last_poll_ok: true,
      repos: server.shared ? { [repo]: { project: "work", shared: true, available: false, members: 2, last_fetch_at: null,
        last_error: null } } : {},
      recent: server.shared ? [{ at: "2026-12-01T09:00:00Z", repo, kind: "fetched", detail: "3 commit(s)" }] : [],
      own_workspace_id: own, watch_branch: "main" });
  }
  if (path === "/project-sharing/check") return Response.json({ ok: true, cadence: "running" });
  if (path.startsWith("/xo-projects/work/commits")) return Response.json({ project_id: "work", branch: "main", source: "origin/main",
    behind: server.behind, path: "/home/sample/work", commits: [commit("Fix the login loop"), commit("Already applied")] });
  if (path === "/xo-projects/work/members") return Response.json({ project_id: "work", repo, own_workspace_id: own,
    members: [{ workspace_id: own, role: "owner", status: "active", bound: true },
      { workspace_id: "space-other", role: "member", status: "active", bound: false },
      { workspace_id: "space-gone", role: "member", status: "revoked" }] });
  if (path === "/xo-projects/work/share" || path === "/xo-projects/work/revoke") return Response.json({ ok: true, repo });
  if (path === "/xo-projects/work/apply") { server.behind = 0; return Response.json({ project_id: "work", branch: "main", applied: 1, head: "b" }); }
  if (path === "/xo-projects/work/removal") return Response.json(server.removal);
  if (method === "DELETE" && path === "/xo-projects/work") return Response.json({ project_id: "work", removed: true });
  if (method === "DELETE" && path.startsWith("/chat/worktrees/")) return Response.json({ removed: true, forced: false });
  return Response.json({ models: [] });
};

const { createIntel } = await import("../intel.js");
const { createProjectSettings } = await import("../project-settings.js");
const intel = createIntel({ world, PROJ: (p) => p, record() {}, onChange() {} });
const settings = createProjectSettings({ world, writes: intel.writes, PROJ: (p) => p, iconOf: () => "" });
const box = /** @type {HTMLElement} */ (document.querySelector("dialog.ps"));
const settle = async () => { for (let i = 0; i < 8; i++) await new Promise((resolve) => setTimeout(resolve, 0)); };
const text = () => box.querySelector(".ps-body")?.textContent ?? "";
/** @param {string} selector */
const click = async (selector) => {
  const target = box.querySelector(selector);
  assert.ok(target, selector);
  target.dispatchEvent(new window.Event("click", { bubbles: true }));
  await settle();
};
/** @param {string} selector @param {string} value */
const type = async (selector, value) => {
  const input = /** @type {HTMLInputElement} */ (box.querySelector(selector));
  assert.ok(input, selector);
  input.value = value;
  input.dispatchEvent(new window.Event("input", { bubbles: true }));
  await settle();
};
const writes = (/** @type {string} */ method) => calls.filter((c) => c.method === method);

try {
  // a project nobody else has: the empty state, and Share checks the ID before it asks the server
  server.shared = false; server.behind = 0;
  settings.open("work", "sharing");
  await settle();
  assert.equal(box.querySelector("#ps-title")?.textContent, "Sharing");
  assert.match(text(), /No other Space has access yet/);
  assert.doesNotMatch(text(), /Waiting to apply|Recent activity/, "nothing to apply and nothing seen: neither group shows");
  assert.equal(calls.filter((c) => c.path.endsWith("/members")).length, 0, "an unshared project's members aren't read");
  for (const [bad, why] of [["two words", /no spaces/], [own, /this Space's own ID/]]) {
    await type("#shr-id", String(bad));
    box.querySelector("[data-shr-form]")?.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
    await settle();
    assert.match(box.querySelector("#shr-id-err")?.textContent ?? "", why);
  }
  assert.equal(writes("POST").length, 0, "a refused ID never reaches the server");
  await type("#shr-id", " space-new ");
  box.querySelector("[data-shr-form]")?.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  await settle();
  assert.deepEqual(writes("POST").map((c) => [c.path, c.body]), [["/xo-projects/work/share", { workspace_id: "space-new" }]]);
  assert.match(text(), /Shared with space-new/);

  // a shared project: what's waiting, who has access, what the relay saw
  calls = [];
  server.shared = true; server.behind = 1;
  settings.open("work", "sharing");
  await settle();
  assert.match(text(), /1 new commit on origin\/main/);
  assert.match(text(), /Fix the login loop/);
  assert.doesNotMatch(text(), /Already applied/, "only the commits HEAD is behind are listed");
  assert.match(text(), /Spaces with access · 1/, "this Space and revoked ones aren't counted");
  assert.match(text(), /space-other/);
  assert.match(text(), /hasn't checked in yet/);
  assert.doesNotMatch(text(), /space-gone/);
  assert.match(text(), /Recent activity.*Fetched 3 commits/s);

  await click('[data-shr="apply"]');
  assert.deepEqual(writes("POST").map((c) => c.path), ["/xo-projects/work/apply"]);
  assert.match(text(), /Applied 1 commit/);
  assert.doesNotMatch(text(), /Waiting to apply/, "applied: nothing waits any more");

  await click('[data-shr="revoke"][data-ws="space-other"]');
  assert.match(text(), /Revoke space-other\?/, "Revoke asks first");
  assert.equal(writes("POST").length, 1, "asking writes nothing");
  await click('[data-shr="keep"]');
  assert.doesNotMatch(text(), /Revoke space-other\?/);
  await click('[data-shr="revoke"][data-ws="space-other"]');
  await click('[data-shr="revoke-yes"]');
  assert.deepEqual(writes("POST").at(-1), { method: "POST", path: "/xo-projects/work/revoke", body: { workspace_id: "space-other" } });

  // the relay's status can't be read: the server's words, and Check again
  calls = [];
  server.statusFails = true;
  settings.open("work", "sharing");
  await settle();
  assert.match(text(), /The relay isn't answering\./);
  await click('[data-shr="check"]');
  assert.deepEqual(writes("POST").map((c) => c.path), ["/project-sharing/check"]);
  server.statusFails = false;

  // removal blocked: each blocker with a way to clear it, and Remove stays off even with the name typed
  calls = [];
  server.removal = { project_id: "work", can_remove: false, peers: [], repo, members: [],
    blockers: [{ code: "linked_worktree", message: "Remove this repository's linked worktrees before removing the project." }],
    worktrees: { removable: [{ path: ".xo/worktrees/t1", branch: "xo/t1", xo: true, chat_id: "c1", thread_ts: "t1" }],
      blocking: [{ path: ".xo/worktrees/t2", branch: "xo/t2", xo: true, chat_id: "c2", thread_ts: "t2", reason: "Kept: 2 unpushed commits" }] } };
  settings.open("work", "project");
  await settle();
  assert.equal(box.querySelector("#ps-title")?.textContent, "Project");
  assert.match(text(), /\/home\/sample\/work/, "About shows the folder");
  assert.match(text(), /github\.com\/example-org\/work/, "and the repository");
  assert.match(text(), /Remove this repository's linked worktrees/);
  assert.match(text(), /Kept: 2 unpushed commits/);
  assert.ok(box.querySelector('[data-set-open="worktrees"]'), "worktrees that hold work link to where they're cleared");
  assert.ok(box.querySelector('[data-ps-page="sharing"].btn'), "other Spaces with access link to Sharing");
  await type("#psr-name", "work");
  assert.ok(box.querySelector('[data-psr="remove"]')?.hasAttribute("disabled"), "a blocker keeps Remove off");
  await click('[data-psr="worktree"][data-key="c1/t1"]');
  assert.deepEqual(writes("DELETE").map((c) => c.path), ["/chat/worktrees/c1/t1"]);
  await click('[data-set-open="worktrees"]');
  assert.ok(!settings.isOpen, "opening Settings › Worktrees steps this window aside");

  // nothing blocks: only the project's name, typed, turns Remove on; then it's gone and the list is read again
  calls = [];
  server.removal = { project_id: "work", can_remove: true, peers: [], repo: null, members: [], blockers: [], worktrees: blank };
  settings.open("work", "project");
  await settle();
  assert.match(text(), /Nothing stands in the way/);
  assert.match(text(), /no repository, so this may be its only copy/);
  const remove = () => box.querySelector('[data-psr="remove"]');
  assert.ok(remove()?.hasAttribute("disabled"), "off until the name is typed");
  await type("#psr-name", "wor");
  assert.ok(remove()?.hasAttribute("disabled"), "a different name keeps it off");
  await type("#psr-name", "work");
  assert.ok(!remove()?.hasAttribute("disabled"), "the project's name turns it on");
  await click('[data-psr="remove"]');
  assert.deepEqual(writes("DELETE").map((c) => [c.path, c.body]), [["/xo-projects/work", { confirm_project_id: "work" }]]);
  assert.ok(!settings.isOpen, "the window closes");
  assert.equal(refreshed, 1, "the project list is read again");
} finally {
  settings.dispose();
}
