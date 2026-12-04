import assert from "node:assert/strict";
import { dom } from "../../../tests/lib/dom.mjs";
import { createSetup } from "../setup.js";

const { document } = await dom('<div id="cs-pop"></div>');
const runtimes = ["claude_code", "antigravity", "codex", "grok_build"].map((name) => ({ name }));
const C = { prefs: { agent: "grok_build" }, read: new Set(runtimes.map((r) => r.name)), failed: new Map(), models: new Map(), pop: { open: true, part: "model" } };
const setup = createSetup(C, {
  world: { state: { projects: [], runtimes } },
  runtime: (name) => runtimes.find((r) => r.name === name) || runtimes[0],
  schedule() {}, feature: () => null, cliName: (name) => name,
});
setup.renderSetup();
const agents = [...document.querySelectorAll('[data-cs-agent]')];
assert.equal(agents.length, 4);
assert.ok(agents.every((row) => row.matches('.iq-opts > .iq-opt')), "runtime choices use the project picker's individual rows instead of an overflowing segmented track");
assert.ok(agents.every((row) => row.querySelector('.iq-mk .agm') && row.querySelector('.iq-n') && row.querySelector('.iq-ck')));
assert.deepEqual(agents.filter((row) => row.getAttribute('aria-checked') === 'true').map((row) => row.dataset.csAgent), ['grok_build']);
assert.equal(agents.filter((row) => row.getAttribute('tabindex') === '0').length, 1);
