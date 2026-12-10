// The permission picker lists only the modes it can name: a mode the runtime adds later shows no raw id.

import assert from "node:assert/strict";
import { dom } from "../../../tests/lib/dom.mjs";
import { createSetup } from "../setup.js";

const { document } = await dom('<button id="open">Permissions</button><div id="cs-pop" tabindex="-1" hidden></div>');
const C = { prefs: { mode: "auto" }, read: new Set(), failed: new Map(), models: new Map(), pop: { open: false } };
const values = ["ask", "accept_edits", "plan", "deny_unasked", "auto", "auto_reviewed", "bypass"];
const setup = createSetup(C, {
  world: { state: { projects: [] } }, runtime: () => null, schedule() {}, cliName: () => "Agent",
  feature: (_, name) => name === "permissions.mode" ? { values } : null,
});
await setup.openSetup(document.getElementById("open"), "mode");
const rows = [...document.querySelectorAll("[data-csmode]")].map((row) => row.querySelector(".iq-n")?.textContent);
assert.deepEqual(rows, ["Plan only", "Ask first", "Edits", "Auto", "Rules only"]);
