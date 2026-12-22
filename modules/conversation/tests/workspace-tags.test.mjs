// The line by the composer: in the Workspace it names every project a message is passed to; elsewhere, the one it goes to.
import assert from "node:assert/strict";
import { dom } from "../../../tests/lib/dom.mjs";
import { createComposerTarget } from "../target.js";

const { document } = await dom('<div id="target"></div><textarea id="say"></textarea>');
const say = document.querySelector("#say"), target = document.querySelector("#target");
const MK = { view: "ws", say, target };
const projects = [{ id: "workspace", name: "Workspace" }, { id: "demo", name: "Demo" }, { id: "shop", name: "Shop & Co" }];
const { targetLineRender } = createComposerTarget({
  MK, world: { state: { projects } }, CH: { isChats: () => false }, PHONE: { matches: false },
  PROJ: (id) => projects.find((project) => project.id === id)?.name ?? id,
  convThread: () => null, convProject: () => "demo", liveBlock: () => "", hushed: () => false, isBusy: () => false,
  sendWhileRunning: () => null, noun: (word) => word,
});
const line = (view, text) => {
  MK.view = view; say.value = text; targetLineRender();
  return target.textContent.trim();
};

assert.equal(line("ws", "hello"), "To the Workspace coordinator· @ to pass it to a project");
assert.equal(target.title, "Pass it to a project (@)");
assert.equal(line("ws", "@demo and @shop: list your open work"), "To the Workspace coordinator · passed to Demo, Shop & Co");
target.querySelector(".muted").remove();
assert.equal(target.textContent.trim(), "To the Workspace coordinator", "where the names don't fit, the whole phrase goes, commas too");
assert.equal(line("ws", "@workspace @demo status?"), "To the Workspace coordinator · passed to Demo", "the Workspace isn't passed its own message");
assert.equal(line("ws", "@nobody hello"), "To the Workspace coordinator· @ to pass it to a project");

assert.equal(line("p:demo", "@shop @demo hello"), "New work for Shop & Co", "in a project's chat the first tag still sends it there");
assert.equal(line("p:demo", "hello"), "To the Demo coordinator");
assert.equal(target.title, "Aim at a project (@)");
console.log("workspace-tags: ok");
