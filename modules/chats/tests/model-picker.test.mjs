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
  { id: "opus", name: "Opus 5.5", offered: true },
  { id: "sonnet", name: "Sonnet 5.5", offered: true },
]);
setup.renderSetup();
assert.deepEqual([...document.querySelectorAll('[data-cs-model] .iq-n')].map((n) => n.textContent), ["Opus 5.5", "Sonnet 5.5"]);
assert.equal(document.querySelector('[data-cs-model="opus"]').getAttribute("aria-checked"), "true");
C.prefs.model = "opus";
setup.renderSetup();
assert.equal(document.querySelectorAll('[data-cs-model][aria-checked="true"]').length, 1);
assert.equal(document.querySelector('[data-cs-model="opus"]').getAttribute("tabindex"), "0");
C.prefs.model = null;
// one model whose older ids stand for its levels: one row, and its levels as the CLI lists and names them
const levels = [{ id: "high", label: "High", description: null }, { id: "xhigh", label: "XHigh", description: "Thinks longest" },
  { id: "low", label: "Low", description: null }];
C.models.set("grok_build", [
  { id: "hydrogen", name: "Hydrogen", is_default: true, offered: true, takes_effort: true, effort_options: levels, default_effort: "high",
    aliases: { "hydrogen-low": "low" } },
  { id: "hydrogen-low", name: "Hydrogen", offered: false, takes_effort: true, effort_options: [levels[2]] },
]);
C.prefs.effort = "xhigh";
setup.renderSetup();
assert.deepEqual([...document.querySelectorAll('[data-cs-model] .iq-n')].map((n) => n.textContent), ["Hydrogen"], "an alias is never a row");
assert.deepEqual([...document.querySelectorAll('[data-cs-effort]')].map((b) => [b.dataset.csEffort, b.textContent]),
  [["high", "High"], ["xhigh", "XHigh"], ["low", "Low"]], "the model's own efforts, in its CLI's order and words");
assert.match(document.querySelector('[data-cs-effort][aria-checked="true"]').closest(".iq-sec").textContent, /Thinks longest/,
  "what the CLI says the chosen effort does");
// a pin saved on an alias: its model's row, at the effort the alias implies; a new effort saves the model's own id
C.prefs.effort = null;
C.prefs.model = "hydrogen-low";
setup.renderSetup();
assert.equal(document.querySelector('[data-cs-model="hydrogen"]').getAttribute("aria-checked"), "true", "the alias's model is the chosen row");
assert.equal(document.querySelector('[data-cs-effort][aria-checked="true"]').dataset.csEffort, "low", "the effort the alias implies");
setup.setPref("effort", "xhigh");
assert.deepEqual([C.prefs.model, C.prefs.effort], ["hydrogen", "xhigh"], "saved as the real model and the new effort");
C.models.set("grok_build", [{ id: "plain", name: "Plain", is_default: true, offered: true, takes_effort: false, effort_options: [] }]);
setup.renderSetup();
assert.equal(document.querySelectorAll('[data-cs-effort]').length, 0, "no Thinking row for a model that takes no effort");
C.prefs.effort = null;
C.models.set("grok_build", [
  { id: "default", name: "Default (recommended)", is_default: true, description: "Opus 5.5 · Best for everyday tasks" },
  { id: "opus", name: "Opus 5.5", offered: true },
  { id: "sonnet", name: "Sonnet 5.5", offered: true },
]);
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
