// A docked answer starts collapsing in the submit event and can still be undone.
import assert from "node:assert/strict";
import { mock } from "node:test";
import { dom } from "../../../tests/lib/dom.mjs";
import { createScope } from "../../../core/kernel/scope.js";

const { document } = await dom('<main tabindex="-1"><div id="tdock"></div></main>');
globalThis.ResizeObserver = class { observe() {} disconnect() {} };
HTMLElement.prototype.animate = () => ({});
const { createDock } = await import("../dock.js");
const { createDockFolds } = await import("../dock-folds.js");
const { COMMIT_MS } = await import("../kit.js");
mock.timers.enable({ apis: ["setTimeout"] });

const scope = createScope();
const el = document.querySelector("#tdock");
const region = document.querySelector("main");
const thread = { id: "thread" };
const need = { key: "question", t: thread, ask: { kind: "question" }, risk: "routine", effort: "decide", admitted: true };
let queued = false;
const D = {
  isOpen: () => false,
  needItems: () => queued ? [] : [need],
  cardHtml: () => '<div class="card-in"><h3 class="c-h" id="question">Which heading?</h3><form><input></form></div>',
  wireCard(_frame, inner, _need, { after }) {
    inner.querySelector("form").addEventListener("submit", () => {
      queued = true;
      void after("allow");
    });
  },
  decisions: () => [{ verb: "Answered", said: "Getting started" }],
  undo() {
    queued = false;
    dock.undoReceipt(need.key);
    return true;
  },
};
const dock = createDock({ scope, el, view: () => "thread", region: () => region }, {
  CH: { isChats: () => false }, D, folds: createDockFolds(), world: { state: { gone: new Map() } },
  convThread: () => thread, schedule() {}, dockGestures() {},
});

function submit() {
  el.querySelector("input").focus();
  el.querySelector("form").dispatchEvent(new Event("submit"));
  const undo = el.querySelector("[data-dock-undo]");
  assert.ok(undo, "the answer receipt is available in the submit event");
  assert.ok(document.activeElement === undo, "focus moves to Undo");
  return undo;
}

try {
  dock.render(D.needItems());
  const undo = submit();
  assert.match(el.querySelector('[role="status"]').textContent, /Answered “Getting started”/);

  mock.timers.tick(COMMIT_MS - 1);
  assert.ok(undo.isConnected, "Undo is still in the dock for the final millisecond of the window");
  undo.click();
  await Promise.resolve();
  assert.ok(el.querySelector("input"), "undo restores the question");

  const nextUndo = submit();
  mock.timers.tick(COMMIT_MS);
  await Promise.resolve();
  await Promise.resolve();
  assert.ok(!nextUndo.isConnected, "the receipt clears when the undo window ends");
} finally {
  scope.dispose();
  mock.timers.reset();
}
