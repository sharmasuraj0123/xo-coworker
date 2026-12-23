// The panel's tab bar: every tab keeps its icon and name and the row scrolls sideways, and + opens its menu under itself, inside the panel.
import assert from "node:assert/strict";
import { dom } from "../../tests/lib/dom.mjs";

const { document, window } = await dom('<div id="el"><div class="stg-bar"></div></div>');
Object.assign(globalThis, { document, window, HTMLElement: window.HTMLElement, Element: window.Element, Node: window.Node });
globalThis.getComputedStyle = () => ({ getPropertyValue: (name) => ({ "padding-right": "8px", "--stg-fade": "24px" })[name] ?? "" });
const resized = [];
globalThis.ResizeObserver = class {
  constructor(callback) { resized.push(callback); }
  observe() {}
  disconnect() {}
};

// Each tab is 100px wide and 4px from the next; the strip shows 250px of them.
const span = Object.getPrototypeOf(document.createElement("span"));
const at = (tab) => [...tab.parentElement.children].indexOf(tab);
Object.defineProperty(span, "offsetLeft", { configurable: true, get() { return this.classList.contains("stg-tw") ? at(this) * 104 : 0; } });
Object.defineProperty(span, "offsetWidth", { configurable: true, get() { return this.classList.contains("stg-tw") ? 100 : 0; } });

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
Object.defineProperty(strip, "clientWidth", { get: () => 250 });
Object.defineProperty(strip, "scrollWidth", { get: () => strip.children.length * 104 - 4 });
strip.scrollLeft = 0;
const resize = () => resized.forEach((callback) => callback());
const whole = () => [...strip.querySelectorAll(".stg-tab")].every((tab) => tab.querySelector(".stg-ti svg") && tab.querySelector(".stg-tl")?.textContent);
const wheel = (deltaX, deltaY) => {
  const event = new window.Event("wheel", { bubbles: true, cancelable: true });
  Object.assign(event, { deltaX, deltaY, ctrlKey: false });
  strip.dispatchEvent(event);
  return event.defaultPrevented;
};

bar.paint({ tabs: [...TABS, ...TOOLS], selected: "threads", tools: TOOLS, open: () => false, full: false });
const edge = () => ["is-more-start", "is-more-end"].filter((name) => strip.classList.contains(name)).join(" ");
assert.equal(strip.scrollLeft, 0, "the first tab shows from the start");
assert.ok(whole(), "short of room, every tab keeps its icon and its name");
assert.ok(!/is-bare|is-tight/.test(strip.className), "nothing collapses: no tab loses its icon or its name");
assert.equal(edge(), "is-more-end", "the right edge fades: there are more tabs past it");
bar.paint({ tabs: [...TABS, ...TOOLS], selected: "artifacts", tools: TOOLS, open: () => false, full: false });
assert.equal(strip.scrollLeft, 2 * 104 + 100 + 24 - 250, "a tab past the right edge scrolls into view, whole and clear of the fade");
assert.equal(edge(), "is-more-start is-more-end");
bar.paint({ tabs: [...TABS, ...TOOLS], selected: "map", tools: TOOLS, open: () => false, full: false });
assert.equal(strip.scrollLeft, 5 * 104 - 4 - 250, "the last tab takes the row to its end, and no further");
assert.equal(edge(), "is-more-start");
bar.paint({ tabs: [...TABS, ...TOOLS], selected: "changes", tools: TOOLS, open: () => false, full: false });
assert.equal(strip.scrollLeft, 104 - 24, "and one past the left edge too");
resize();
assert.equal(strip.scrollLeft, 80, "a resize keeps the tab that shows in view, and doesn't move a row that already shows it");
assert.ok(wheel(0, 60), "a mouse wheel over the tabs scrolls them sideways");
assert.equal(strip.scrollLeft, 140);
assert.equal(wheel(30, 0), false, "a trackpad's own sideways scroll is left to the browser");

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

console.log("ok panel bar: whole tabs that scroll, + menu under +");
