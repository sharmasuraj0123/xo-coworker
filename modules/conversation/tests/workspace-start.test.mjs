// @ts-check
import assert from "node:assert/strict";
import { createScope } from "../../../core/kernel/scope.js";
import { dom } from "../../../tests/lib/dom.mjs";
import { createWorkspaceStart } from "../workspace-start.js";

const { document, window } = await dom('<main id="app"><div id="scroller"><div id="column"><div id="ws-head"></div></div><div id="dock"></div></div>'
  + '<form id="composer"><textarea id="say"></textarea></form></main>');
const app = document.querySelector("#app"), scroller = document.querySelector("#scroller"), say = document.querySelector("#say");
globalThis.cancelAnimationFrame ||= clearTimeout;
let latest = 0;
scroller.scrollTo = () => latest++;
globalThis.WheelEvent = class extends window.Event {
  constructor(type, init = {}) { super(type, init); this.deltaY = init.deltaY ?? 0; }
};
globalThis.KeyboardEvent = class extends window.Event {
  constructor(type, init = {}) { super(type, init); Object.assign(this, { key: init.key, shiftKey: !!init.shiftKey, isComposing: false }); }
};
globalThis.TouchEvent = class extends window.Event {};
const tick = () => new Promise((resolve) => setTimeout(resolve, 5));
const wheel = (deltaY) => scroller.dispatchEvent(new WheelEvent("wheel", { bubbles: true, deltaY }));

let renders = 0, scope = createScope(), start = createWorkspaceStart(scope, () => renders++);
assert.equal(start.layout("ws"), true, "a fresh load on the Workspace opens on its start");
assert.ok(app.hasAttribute("data-ws-start"));
wheel(40);
assert.equal(start.isOn(), true, "scrolling down keeps the start");
wheel(-40);
assert.equal(renders, 1, "the first look back draws the chat");
assert.equal(start.layout("ws"), false);
assert.ok(!app.hasAttribute("data-ws-start"));
await tick();
assert.equal(latest, 1, "the chat opens on its latest message");
const dock = document.querySelector("#dock"), column = document.querySelector("#column");
assert.ok(dock.classList.contains("ws-land") && dock.style.getPropertyValue("--ws-from").endsWith("px"), "the composer glides to its place");
assert.ok(column.classList.contains("ws-reveal"), "the chat fades in above it");
dock.dispatchEvent(new window.Event("animationend"));
column.dispatchEvent(new window.Event("animationend"));
assert.ok(!dock.classList.contains("ws-land") && !column.classList.contains("ws-reveal"), "and both settle once it has played");
scope.dispose();

scope = createScope(); start = createWorkspaceStart(scope, () => renders++);
start.layout("ws");
start.layout("inbox");
assert.equal(start.layout("ws"), false, "back on the Workspace later in the session, the older chat stays");
scope.dispose();

scope = createScope(); start = createWorkspaceStart(scope, () => renders++);
start.layout("t:some-thread");
assert.equal(start.layout("ws"), false, "a load that opened elsewhere never shows the start");
scope.dispose();

scope = createScope(); start = createWorkspaceStart(scope, () => renders++);
start.layout("ws");
say.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
await tick();
assert.equal(start.isOn(), true, "Enter on an empty composer sends nothing and keeps the start");
say.value = "Ship the release notes";
say.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
say.value = "";
await tick();
assert.equal(start.isOn(), false, "a sent message brings the chat");
scope.dispose();

scope = createScope(); start = createWorkspaceStart(scope, () => renders++);
start.layout("ws");
const older = document.createElement("button");
older.dataset.wsOlder = "";
document.querySelector("#ws-head").append(older);
older.click();
assert.equal(start.isOn(), false, "Earlier messages brings the chat");
await tick();
scope.dispose();
