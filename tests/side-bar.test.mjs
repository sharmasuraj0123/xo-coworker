// The sidebar reflects the saved order and responds to its customization controls.
import assert from "node:assert/strict";
import { bootPage } from "./lib/page.mjs";
import { publishedRules } from "./lib/css-snapshot.mjs";
import { createScope } from "../core/kernel/scope.js";
import { deferred, same } from "./lib/dom.mjs";
import { createSide } from "../shell/rail/side.js";

const { document, window } = await bootPage();
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const mine = { layout: {} };
const synced = deferred();
let shapeChanged;
const shape = {
  synced: synced.promise,
  get: (key) => mine[key],
  onChange: (listener) => { shapeChanged = listener; return () => { shapeChanged = undefined; }; },
  patchMine({ layout: { side } }) {
    if (side === null) delete mine.layout.side;
    else mine.layout.side = side;
    return { ok: true };
  },
};
const scope = createScope();
let jumps = 0;
const deps = { shape, keys: { hint: () => "" }, announce() {}, render() {}, toggleJump() { jumps++; } };
const SIDE = createSide({ ...deps, scope });

const ids = ["ws", "inbox", "arts", "automations", "launchpad", "runtimes", "accounts", "usage", "routing", "rules", "worktrees", "keys"];
assert.deepEqual(SIDE.bar(), { order: ids, shown: ["ws", "inbox", "arts", "automations"] }, "the default: Workspace, Inbox, Artifacts, Automations; Launchpad, Runtimes and other Settings pages in More");
assert.ok(SIDE.isDefault());

// More's pins from before carry over
store.set("xo-side-pins", JSON.stringify(["rules", "gone"]));
assert.deepEqual(SIDE.bar().shown, ["ws", "inbox", "arts", "automations", "rules"]);
store.set("xo-side-bar", "{broken");
assert.deepEqual(SIDE.bar().shown, ["ws", "inbox", "arts", "automations", "rules"], "invalid legacy JSON falls back to the old pins");
store.clear();

const browserStorage = globalThis.localStorage;
const log = console.error;
const storageErrors = [];
console.error = (error) => storageErrors.push(error);
try {
  const unavailable = new DOMException("Storage was blocked", "SecurityError");
  globalThis.localStorage = { ...browserStorage, getItem() { throw unavailable; }, setItem() { throw unavailable; } };
  SIDE.fold(true, { quiet: true });
  assert.equal(SIDE.folded, true, "blocked storage does not prevent a fold");
  assert.ok(SIDE.isDefault(), "blocked reads keep the default layout");
  assert.deepEqual(storageErrors, []);
  const fault = new Error("Unexpected storage write failure");
  globalThis.localStorage = { ...browserStorage, setItem() { throw fault; } };
  SIDE.fold(false, { quiet: true });
  assert.deepEqual(storageErrors, [fault], "unexpected storage failures reach the shared reporter");
} finally {
  console.error = log;
  globalThis.localStorage = browserStorage;
}

// keep and leave: a place in the bar or in More
SIDE.pin("runtimes", true); SIDE.pin("automations", false); SIDE.pin("worktrees", true);
assert.deepEqual(SIDE.bar().shown, ["ws", "inbox", "arts", "runtimes", "worktrees"], "Runtimes pinned back from More");
assert.ok(!SIDE.isDefault());

// reorder: one step (the grip's ↑ ↓), at the ends it stays; before another (a drop), or to the end
SIDE.move("arts", -1); assert.deepEqual(SIDE.bar().order.slice(0, 4), ["ws", "arts", "inbox", "automations"]);
SIDE.move("ws", -1); assert.equal(SIDE.bar().order[0], "ws");
SIDE.move("keys", 1); assert.equal(SIDE.bar().order.at(-1), "keys");
SIDE.move("worktrees", 0, "ws"); assert.equal(SIDE.bar().order[0], "worktrees");
SIDE.move("ws", 0, ""); assert.equal(SIDE.bar().order.at(-1), "ws");

// kept in your shape, not this browser
assert.deepEqual(mine.layout.side.shown, ["ws", "inbox", "arts", "runtimes", "worktrees"]);
assert.ok(!store.has("xo-side-bar"));

// what's saved is made whole: an unknown place is dropped, a new one joins at the end, hidden (the Inbox aside, below)
mine.layout.side = { order: ["arts", "nope", "ws"], shown: ["arts", "nope"] };
const b = SIDE.bar();
assert.deepEqual(b.order.slice(0, 3), ["arts", "ws", "inbox"]);
assert.equal(b.order.length, ids.length);
assert.deepEqual(b.shown.filter((x) => x !== "inbox"), ["arts"]);

// a sidebar saved with Home and Chats: those are gone, and the Workspace and the Inbox arrive at the top of the bar, not hidden in More
mine.layout.side = { order: ["home", "chats", "arts"], shown: ["home", "chats"] };
const withInbox = SIDE.bar();
assert.deepEqual(withInbox.order.slice(0, 3), ["ws", "inbox", "arts"]);
assert.deepEqual(withInbox.shown, ["ws", "inbox"]);
assert.ok(b.shown.includes("inbox"), "even when the place before it is in More");
// once it's in what you saved, your choice stands
mine.layout.side = { order: ["ws", "arts", "inbox"], shown: ["ws"] };
assert.deepEqual(SIDE.bar().shown, ["ws"]);

// Reset to default
SIDE.reset(); assert.ok(SIDE.isDefault()); assert.equal(mine.layout.side, undefined);

// this browser's old copy moves into your shape once (not when your shape already has one)
store.set("xo-side-bar", JSON.stringify({ order: ids, shown: ["ws", "rules"] }));
synced.resolve();
await synced.promise;
assert.deepEqual(mine.layout.side.shown, ["ws", "rules"]);
assert.ok(!store.has("xo-side-bar"));
assert.equal(Boolean(document.querySelector('#side .nav > [data-set-open="rules"]')), true);
mine.layout.side = { order: ids, shown: ["runtimes"] };
shapeChanged();
assert.equal(document.querySelector("#nv-ws").hidden, true);

const more = document.querySelector("#nv-more");
const pop = document.querySelector("#side-more");
const click = (node) => node.dispatchEvent(new window.Event("click", { bubbles: true }));
more.getBoundingClientRect = () => ({ top: 36, right: 120 });
click(more);
const edit = [...pop.querySelectorAll('[role="menuitem"]')].at(-1);
assert.equal(edit.textContent, "Edit the sidebar…");
click(edit);
assert.equal(pop.getAttribute("role"), "dialog");
assert.equal(pop.getAttribute("aria-label"), "Edit the sidebar");
const grip = pop.querySelector('[data-se-grip="runtimes"]');
assert.equal(grip.getAttribute("aria-label"), "Move Runtimes: up or down arrow");
assert.equal(Boolean(grip.querySelector("svg")), true);
grip.dispatchEvent(Object.assign(new window.Event("keydown", { bubbles: true }), { key: "ArrowUp" })); // past Launchpad
pop.querySelector('[data-se-grip="runtimes"]').dispatchEvent(Object.assign(new window.Event("keydown", { bubbles: true }), { key: "ArrowUp" }));
pop.querySelector('[data-se-grip="runtimes"]').dispatchEvent(Object.assign(new window.Event("keydown", { bubbles: true }), { key: "ArrowUp" }));
pop.querySelector('[data-se-grip="runtimes"]').dispatchEvent(Object.assign(new window.Event("keydown", { bubbles: true }), { key: "ArrowUp" }));
assert.deepEqual(SIDE.bar().order.slice(0, 5), ["ws", "runtimes", "inbox", "arts", "automations"]);
same(document.activeElement, pop.querySelector('[data-se-grip="runtimes"]'));
const target = pop.querySelector('[data-se="arts"]');
target.getBoundingClientRect = () => ({ top: 20 });
Object.defineProperty(target, "offsetHeight", { value: 40 });
target.dispatchEvent(Object.assign(new window.Event("drop", { bubbles: true, cancelable: true }), {
  clientY: 21, dataTransfer: { getData: (type) => type === "text/x-xo-place" ? "runtimes" : "" },
}));
assert.deepEqual(SIDE.bar().order.slice(0, 5), ["ws", "inbox", "runtimes", "arts", "automations"]);
const ws = pop.querySelector('[data-se-sw="ws"]');
assert.equal(ws.getAttribute("role"), "switch");
assert.equal(ws.getAttribute("aria-label"), "Keep Workspace in the sidebar");
assert.equal(ws.getAttribute("aria-checked"), "false");
click(ws);
assert.equal(pop.querySelector('[data-se-sw="ws"]').getAttribute("aria-checked"), "true");
assert.equal(document.querySelector("#nv-ws").hidden, false);
click(pop.querySelector("[data-se-reset]"));
assert.equal(pop.querySelector("[data-se-reset]").hasAttribute("disabled"), true);
click(pop.querySelector("[data-se-done]"));
assert.equal(pop.getAttribute("role"), "menu");
assert.deepEqual([...pop.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent), ["Launchpad", "Runtimes", "Edit the sidebar…"], "by default More holds Launchpad and Runtimes");
assert.equal(document.querySelector("#nv-lp").hidden, true, "Launchpad waits in More");
assert.equal(document.querySelector("#nv-chats"), null, "Chats is no longer a place in the sidebar");
assert.equal(Boolean(document.querySelector("#nv-pins")), false);

pop.querySelector('[role="menuitem"]').focus();
scope.dispose();
assert.equal(scope.size, 0);
assert.equal(shapeChanged, undefined);
assert.equal(pop.hidden, true);
assert.equal(pop.childElementCount, 0);
same(document.activeElement, more);
click(more);
click(document.querySelector("#side-jump"));
assert.equal(pop.hidden, true);
assert.equal(jumps, 0);
const nextScope = createScope();
createSide({ ...deps, scope: nextScope });
click(more);
assert.equal(pop.hidden, false);
assert.equal(pop.querySelectorAll("[data-side-edit]").length, 1);
click(document.querySelector("#side-jump"));
assert.equal(jumps, 1);
nextScope.dispose();

const editorRules = publishedRules().filter(({ sel }) => /^\.(?:sm-sep\b|se-)/.test(sel));
assert.ok(editorRules.some(({ sel }) => sel === ".se-grip"));
assert.ok(editorRules.some(({ sel }) => sel === ".sm-sep"));
for (const { sel, declarations } of editorRules) {
  for (const { v } of declarations) assert.doesNotMatch(v.replace(/\b1px solid\b/g, ""), /\b\d+(\.\d+)?(px|rem|ms)\b|#[0-9a-f]{3,8}\b/i, sel);
}
console.log("side-bar: ok");
