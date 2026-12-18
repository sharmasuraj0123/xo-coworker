// The panel's tab bar: the tabs keep their names while there is room, and + opens its menu under itself, inside the panel.
import assert from "node:assert/strict";
import { dom } from "../../tests/lib/dom.mjs";

const { document, window } = await dom('<div id="el"><div class="stg-bar"></div></div>');
Object.assign(globalThis, { document, window, HTMLElement: window.HTMLElement, Element: window.Element, Node: window.Node });
globalThis.getComputedStyle = () => ({ getPropertyValue: (name) => name === "padding-right" ? "8px" : "" });
const resized = [];
globalThis.ResizeObserver = class {
  constructor(callback) { resized.push(callback); }
  observe() {}
  disconnect() {}
};

// A label is 60px wide; whether it gets them depends on the room the test gives the strip, with icons and without.
const room = { named: true, bare: true };
const span = Object.getPrototypeOf(document.createElement("span"));
Object.defineProperty(span, "scrollWidth", { configurable: true, get() { return this.classList.contains("stg-tl") ? 60 : 0; } });
Object.defineProperty(span, "clientWidth", {
  configurable: true,
  get() {
    const strip = this.closest(".stg-tabs");
    if (!this.classList.contains("stg-tl") || !strip) return 0;
    if (strip.classList.contains("is-tight")) return 60;
    return (strip.classList.contains("is-bare") ? room.bare : room.named) ? 60 : 40;
  },
});

const { createBar } = await import("../panel/bar/bar.js");
const el = document.getElementById("el");
const scope = {
  listen: (target, type, fn) => target.addEventListener(type, fn),
  effect: () => () => {},
  observe: () => () => {},
  frame: (fn) => fn(),
  signal: new AbortController().signal,
};
const bar = createBar({ el, scope, actions: { select() {}, close() {}, tool() {} } });
const TABS = [
  { id: "threads", label: "Threads", icon: "threads" },
  { id: "changes", label: "Changes", icon: "changes" },
  { id: "artifacts", label: "Artifacts", icon: "artifacts" },
  { id: "files", label: "Files", icon: "folder" },
];
const TOOLS = [{ id: "map", label: "Map", icon: "map", tool: true }];
const strip = el.querySelector(".stg-tabs");
const looks = () => ["is-bare", "is-tight"].filter((name) => strip.classList.contains(name)).join(" ") || "named";
const refit = () => resized.forEach((callback) => callback());

bar.paint({ tabs: TABS, selected: "files", tools: TOOLS, open: () => false, full: false });
assert.equal(looks(), "named", "with room, every tab keeps its icon and its name, Files showing or not");
room.named = false;
refit();
assert.equal(looks(), "is-bare", "short of room, the tabs drop their icons and keep their names");
room.bare = false;
refit();
assert.equal(looks(), "is-tight", "only when the names alone don't fit do the idle tabs keep just their icons");
room.named = room.bare = true;
refit();
assert.equal(looks(), "named", "given room again, the names and icons come back");

// +: its menu opens under it, from its left edge, and stays inside the bar's right padding.
const add = el.querySelector("[data-stg-add]");
const list = el.querySelector(".stg-menu");
const panelBar = el.querySelector(".stg-bar");
const sizes = { left: 120 };
Object.defineProperty(list, "offsetParent", { get: () => panelBar });
Object.defineProperty(list, "offsetWidth", { get: () => 168 });
Object.defineProperty(panelBar, "clientWidth", { get: () => 470 });
Object.defineProperty(add, "offsetLeft", { get: () => sizes.left });
add.click();
assert.equal(list.hidden, false);
assert.equal(add.getAttribute("aria-expanded"), "true");
assert.equal(list.style.left, "120px", "the menu starts under +");
assert.equal(add.hasAttribute("title"), false, "+'s tooltip doesn't cover the open menu");
add.click();
assert.equal(list.hidden, true, "+ again closes it");
assert.equal(add.title, "Open a tool", "and its tooltip is back");
sizes.left = 380;
add.click();
assert.equal(list.style.left, "294px", "near the bar's end the menu moves left, to end at the bar's padding (470 - 8 - 168)");
document.body.dispatchEvent(new window.Event("pointerdown", { bubbles: true }));
assert.equal(list.hidden, true, "a press outside closes it");

console.log("ok panel bar: names while they fit, + menu under +");
