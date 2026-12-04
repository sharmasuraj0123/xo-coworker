import assert from "node:assert/strict";
import { dom, settle } from "../../../tests/lib/dom.mjs";
import { createSetup } from "../setup.js";
import { bindChatControls } from "../controls.js";
import { createChats } from "../chats.js";
import { modelName } from "../model-name.js";

assert.equal(modelName([
  { id: "default", name: "Default (recommended)", is_default: true, description: "Opus 5.5 · Best for everyday tasks" },
  { id: "opus", name: "Opus 5.5" },
], null), "Opus 5.5");
assert.equal(modelName([], null), "Agent's choice");
assert.equal(modelName([{ id: "sol", is_default: true }], null), "sol");

const { document } = await dom('<button id="opener">Model</button><div id="cs-pop"></div>');
const runtimes = ["claude_code", "antigravity", "codex", "grok_build"].map((name) => ({ name }));
const C = { prefs: { agent: "grok_build" }, read: new Set(runtimes.map((r) => r.name)), failed: new Map(), models: new Map(), pop: { open: true, part: "model" } };
const setup = createSetup(C, {
  world: { state: { projects: [], runtimes } },
  runtime: (name) => runtimes.find((r) => r.name === name) || runtimes[0],
  schedule() {}, feature: () => null, cliName: (name) => name,
});
setup.renderSetup();
C.models.set("grok_build", [{ id: "grok", name: "Grok", is_default: true }]);
setup.renderSetup();
assert.equal(document.querySelector('[data-cs-model=""] .iq-n').textContent, "Grok");
assert.equal(document.querySelectorAll('[data-cs-model]').length, 1, "the named default appears once");
C.models.set("grok_build", [
  { id: "default", name: "Default (recommended)", is_default: true, description: "Opus 5.5 · Best for everyday tasks" },
  { id: "opus", name: "Opus 5.5" },
  { id: "sonnet", name: "Sonnet 5.5" },
]);
setup.renderSetup();
assert.deepEqual([...document.querySelectorAll('[data-cs-model] .iq-n')].map((n) => n.textContent), ["Opus 5.5", "Sonnet 5.5"]);
assert.equal(document.querySelector('[data-cs-model="opus"]').getAttribute("aria-checked"), "true");
C.prefs.model = "opus";
setup.renderSetup();
assert.equal(document.querySelectorAll('[data-cs-model][aria-checked="true"]').length, 1);
assert.equal(document.querySelector('[data-cs-model="opus"]').getAttribute("tabindex"), "0");
C.prefs.model = null;
const agentLink = document.querySelector('[data-cs-page="agent"]');
assert.ok(agentLink, "the current agent has a dedicated disclosure row");
assert.match(agentLink.textContent, /Grok Build/);
assert.equal(document.querySelectorAll('[data-cs-agent]').length, 0, "alternatives do not push model and thinking controls out of view");
setup.renderSetup("agent");
const agents = [...document.querySelectorAll('[data-cs-agent]')];
assert.equal(agents.length, 4);
assert.ok(agents.every((row) => row.matches('.iq-opts > .iq-opt')), "runtime choices use the project picker's individual rows instead of an overflowing segmented track");
assert.ok(agents.every((row) => row.querySelector('.iq-mk .agm') && row.querySelector('.iq-n') && row.querySelector('.iq-ck')));
assert.deepEqual(agents.filter((row) => row.getAttribute('aria-checked') === 'true').map((row) => row.dataset.csAgent), ['grok_build']);
assert.equal(agents.filter((row) => row.getAttribute('tabindex') === '0').length, 1);
assert.equal(document.activeElement, agents[3], "opening the agent page focuses the current choice");
setup.renderSetup("model");
assert.equal(document.activeElement, document.querySelector('[data-cs-page="agent"]'), "Back returns focus to the disclosure row");

const popup = document.getElementById("cs-pop");
for (const rt of runtimes) C.models.set(rt.name, []);
bindChatControls({
  scope: { effect: (fn) => fn(), listen: (node, event, fn) => node.addEventListener(event, fn) },
  setup: popup, chats: { ...setup, get setupOpen() { return C.pop.open; } },
  updateComposer() {}, openWorkspace() {},
});
document.querySelector('[data-cs-page="agent"]').click();
const selected = document.activeElement;
const arrow = new Event("keydown", { bubbles: true, cancelable: true });
arrow.key = "ArrowUp";
selected.dispatchEvent(arrow);
assert.equal(C.prefs.agent, "codex");
assert.equal(document.activeElement.dataset.csAgent, "codex", "selection updates without losing keyboard focus");
assert.equal(document.activeElement.getAttribute("aria-checked"), "true");
document.querySelector('[data-cs-page="model"]').click();
assert.match(document.activeElement.textContent, /Codex/);
C.prefs.effort = "high";
document.querySelector('[data-cs-model=""]').click();
assert.equal(C.prefs.effort, "high", "choosing the current model must not reset thinking");
C.pop.anchor = document.getElementById("opener");
const escape = new Event("keydown", { bubbles: true, cancelable: true });
escape.key = "Escape";
document.activeElement.dispatchEvent(escape);
assert.equal(C.pop.open, false);
assert.equal(popup.hidden, true);
assert.equal(document.activeElement, C.pop.anchor, "Escape restores focus to the composer control");

globalThis.fetch = async () => new Response(JSON.stringify({ models: [
  { id: "gpt-6.2-sol", name: "GPT-6.2-Sol", is_default: true, efforts: [], takes_effort: false },
] }), { headers: { "Content-Type": "application/json" } });
const chats = createChats({
  world: { state: { runtimes: [{ name: "codex" }], projects: [] }, onEvent: () => () => {} },
  schedule() {},
}, { cliName: (name) => name });
chats.setPref("agent", "codex");
await chats.openSetup(document.getElementById("opener"), "model");
await settle();
assert.match(chats.chipHtml("chats"), /GPT-6\.2-Sol/);
assert.equal(document.querySelector('[data-cs-model=""] .iq-n').textContent, "GPT-6.2-Sol");
assert.doesNotMatch(chats.chipHtml("chats"), />Default</);
chats.dispose();
