// @ts-check

import assert from "node:assert/strict";
import { dom } from "../../../tests/lib/dom.mjs";

const { document } = await dom('<div id="iq-pop" tabindex="-1" hidden></div><button id="anchor"></button>');
Object.assign(globalThis, { matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) });
const { createIntel } = await import("../intel.js");
const { permOf } = await import("../intel-perm.js");

/** @type {{ chatId: string, permissionMode: string | null }} */
const project = { chatId: "chat", permissionMode: "auto_xo" };
/** @type {typeof project & { id: string, project: string, session: { agent: string } }} */
const thread = { id: "one", project: "demo", chatId: "chat", session: { agent: "codex" }, permissionMode: null };
const runtimes = [{ name: "codex", health: { installed: true, logged_in: true } }];
const world = {
  state: { runtimes, policy: { effective: { allowed: ["codex"] } }, chatPolicy: {} },
  thread: () => thread, project: () => project,
  act: { policyFor: () => null, loadChatPolicy() {}, fetchThread: async () => null, refresh: async () => {} },
};
/** @type {{ text: string, undo?: unknown, refused?: boolean }[]} */
const records = [];
/** @type {{ method: string, path: string, body: Record<string, unknown> | null }[]} */
const sent = [];
let refuse = /** @type {null | { status: number, code: string, message: string }} */ (null);
globalThis.fetch = async (url, init = {}) => {
  const path = new URL(String(url), "http://x").pathname, method = init.method || "GET";
  const body = init.body ? JSON.parse(String(init.body)) : {};
  if (method !== "GET") sent.push({ method, path, body });
  if (refuse && method !== "GET") return Response.json({ detail: { code: refuse.code, message: refuse.message } }, { status: refuse.status });
  if (path.endsWith("/continue")) return Response.json({ thread_id: "next", agent: "codex" });
  const mode = typeof body.permission_mode === "string" ? body.permission_mode : null;
  if (method === "PATCH" && path.includes("/threads/")) { thread.permissionMode = mode; return Response.json({ ts: "one", ...body }); }
  if (method === "PATCH") { project.permissionMode = mode; return Response.json({ id: "chat", ...body }); }
  return Response.json({ models: [] });
};
const flush = () => new Promise(setImmediate);
const pop = /** @type {HTMLElement} */ (document.getElementById("iq-pop")), anchor = document.getElementById("anchor");
const picker = createIntel({ world, PROJ: String, record: (_s, r) => records.push(r), onChange() {} });

// a thread with no setting of its own follows its project's
assert.deepEqual(permOf(world, "t:one"), { kind: "thread", own: null, project: "auto_xo", on: "auto_xo", agent: "codex", offers: null });
assert.equal(permOf(world, "ws"), null, "the Workspace has no permission mode");
await picker.open("t:one", anchor);
await flush();
assert.match(pop.querySelector('[data-lpage="perm"]')?.textContent || "", /Auto \+ XO \(project default\)/);
pop.querySelector('[data-lpage="perm"]')?.click();
assert.equal(pop.querySelector('[data-lperm=""]')?.getAttribute("aria-checked"), "true", "Use project setting is the choice");
assert.match(pop.querySelector('[data-lperm="skip"] .iq-n')?.className || "", /is-danger/);

// its own setting, then back to the project's: null
pop.querySelector('[data-lperm="skip"]')?.click();
await flush();
assert.deepEqual(sent.at(-1), { method: "PATCH", path: "/api/chat/chats/chat/threads/one", body: { permission_mode: "skip" } });
assert.match(pop.textContent || "", /Applies from the next turn\./);
assert.doesNotMatch(pop.querySelector('[data-lpage="perm"]')?.textContent || "", /project default/);
pop.querySelector('[data-lpage="perm"]')?.click();
pop.querySelector('[data-lperm=""]')?.click();
await flush();
assert.deepEqual(sent.at(-1)?.body, { permission_mode: null });
assert.match(records.at(-1)?.text || "", /follows its project again: Auto \+ XO/);

// refused (422): nothing changes, and it says why
refuse = { status: 422, code: "invalid", message: "Not a permission mode" };
pop.querySelector('[data-lpage="perm"]')?.click();
pop.querySelector('[data-lperm="auto"]')?.click();
await flush();
assert.equal(thread.permissionMode, null);
assert.deepEqual(records.at(-1), { text: "Nothing changed: Not a permission mode", refused: true });
picker.close({ apply: false });

// a project's Auto clears its setting; its page has just the three modes
refuse = null;
await picker.open("p:demo", anchor);
await flush();
pop.querySelector('[data-lpage="perm"]')?.click();
assert.equal(pop.querySelectorAll("[data-lperm]").length, 3, "just the three modes");
assert.equal(pop.querySelector('[data-lperm=""]'), null, "a project has nothing to follow");
pop.querySelector('[data-lperm="auto"]')?.click();
await flush();
assert.deepEqual(sent.at(-1), { method: "PATCH", path: "/api/chat/chats/chat", body: { permission_mode: null } });
picker.close({ apply: false });

// continuing a thread as the mode changed (409 permissions_changed): its message, and Try again
refuse = { status: 409, code: "permissions_changed", message: "The permission mode changed. Try again." };
runtimes.push({ name: "claude_code", health: { installed: true, logged_in: true } });
world.state.policy.effective.allowed.push("claude_code");
await picker.open("t:one", anchor, { rt: "claude_code" });
await flush();
pop.querySelector("[data-mv-go]")?.click();
await flush();
assert.match(pop.textContent || "", /The permission mode changed\. Try again\./);
assert.equal(pop.querySelector("[data-mv-go]")?.textContent, "Try again");
refuse = null;
pop.querySelector("[data-mv-go]")?.click();
await flush();
assert.equal(sent.at(-1)?.path, "/api/chat/chats/chat/threads/one/continue");
picker.dispose();
