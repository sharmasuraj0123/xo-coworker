// @ts-check

// The Intelligence chip toggles its own popover: pressed again it closes, whichever composer's chip opened it.
import assert from "node:assert/strict";
import { dom, same, settle } from "./lib/dom.mjs";


const { window, document } = await dom(`<div id="iq-pop" tabindex="-1" hidden></div><button id="iq"></button><button id="tiq"></button><p id="elsewhere">x</p>`);
const g = /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (globalThis));
g.MutationObserver = window.MutationObserver;
g.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
g.localStorage = g.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} };
g.location = new URL("http://127.0.0.1/");
g.fetch = () => new Promise(() => {});
g.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });

const { createIntel } = await import("../modules/chats/intel.js");
const thread = { id: "cmsg_1", chatId: "chat_demo", project: "demo", title: "Tidy", runtime: "claude_code", sessionId: "cse_1", intelligence: {} };
const world = {
  state: { router: null, policy: null, chatPolicy: {}, runtimes: [], threads: [thread] },
  project: () => ({ id: "chat_demo" }), thread: (id) => (id === "cmsg_1" ? thread : null),
  act: { coordinatorAgent: () => null, policyFor: () => null, setPolicy() {}, refresh() {}, fetchThread() {} },
  subscribe() { return () => {}; },
};
const IQ = createIntel({ world, PROJ: (p) => p, onChange() {}, record() {}, onMoved() {} });
const $ = (s) => document.querySelector(s);
const press = (el) => el.dispatchEvent(new window.Event("pointerdown", { bubbles: true }));
// each chip's own click handler, as app.js wires them
const chip = (el, s) => el.addEventListener("click", () => { if (IQ.isOpen) IQ.close(); else IQ.open(s, el); });
chip($("#iq"), "p:demo"); chip($("#tiq"), "t:cmsg_1");
const tap = (el) => { press(el); el.dispatchEvent(new window.Event("click", { bubbles: true })); };

for (const [id, s] of [["#iq", "p:demo"], ["#tiq", "t:cmsg_1"]]) {
  IQ.open(s, $(id)); await settle();
  assert.equal(IQ.isOpen, true, `${id} opens it`);
  assert.equal($(id).getAttribute("aria-expanded"), "true");
  press($(id));
  assert.equal(IQ.isOpen, true, "pointerdown on the anchor leaves the toggle to click");
  press($("#iq-pop"));
  assert.equal(IQ.isOpen, true, "pointerdown inside the picker keeps it open");
  tap($(id)); await settle();
  assert.equal(IQ.isOpen, false, `${id} pressed again closes it`);
  assert.equal($(id).getAttribute("aria-expanded"), "false");
  IQ.open(s, $(id)); await settle();
  press($("#elsewhere"));
  assert.equal(IQ.isOpen, false, `a press elsewhere closes what ${id} opened`);
}

world.state.runtimes = null;
assert.equal(IQ.chipHtml("p:demo"), "", "before the runtimes are read there is no chip to show a raw model id in");
world.state.runtimes = [{ name: "claude_code" }];
assert.match(IQ.chipHtml("t:cmsg_1"), /Default/);
assert.match(IQ.chipHtml("p:demo"), /Auto/);
g.fetch = async () => Response.json({
  models: [
    { id: "first", name: "First model", offered: true, takes_effort: true, effort_options: [{ id: "low", label: "Low" }] },
    { id: "second", name: "Second model", offered: true, takes_effort: true,
      effort_options: [{ id: "low", label: "Low" }, { id: "ultra", label: "Ultra", description: "Hands parts to helpers" }] },
  ],
});
await IQ.open("t:cmsg_1", $("#tiq"));
const row = $('[data-dmodel="second"]');
assert.equal(row.getAttribute("aria-checked"), "false");
tap(row);
assert.equal(row.getAttribute("aria-checked"), "true");
same(document.activeElement, row, "selecting a model keeps the original row");
const effort = $('[data-deffort="ultra"]');
assert.equal(effort.textContent, "Ultra", "thinking is said in the CLI's own words, every effort the model lists");
tap(effort);
assert.equal(effort.getAttribute("aria-checked"), "true");
assert.match($('[data-key="depth"] + .iq-rl').textContent, /Hands parts to helpers/, "and what the CLI says it does");
same(document.activeElement, effort, "selecting effort keeps the original button");
IQ.close({ apply: false });

console.log("intel-chip-toggle: ok");
process.exit(0);
