// @ts-check
import assert from "node:assert/strict";
import { dom } from "./lib/dom.mjs";
import { createWorkspaceHeader } from "../shell/workspace-header.js";

const { document } = await dom('<header id="ws-head"></header>');
const state = { view: "ws", start: true };
const render = createWorkspaceHeader(() => state.view, () => state.start);
const header = document.querySelector("#ws-head");

render();
assert.equal(header.hidden, false);
assert.equal(header.querySelector("h2").textContent, "What should get done?");
assert.equal(header.querySelector("p"), null, "only the heading sits over the composer");
assert.match(header.querySelector("button[data-ws-older]").textContent, /Earlier messages/);

state.start = false;
render();
assert.equal(header.hidden, true, "once the chat shows, the Workspace has no header over it");

state.start = true;
state.view = "inbox";
render();
assert.equal(header.hidden, true);
