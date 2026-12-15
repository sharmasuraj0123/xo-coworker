import assert from "node:assert/strict";
import { dom } from "../../../tests/lib/dom.mjs";
import { reconcile } from "../../../core/ui/redraw.js";
import { createReadingLayout } from "../reading-layout.js";

const { document } = await dom('<div id="scroller"><div id="msgs"></div></div>');
const C = { scroller: document.querySelector("#scroller"), msgs: document.querySelector("#msgs") };
const { foldsBefore } = createReadingLayout({ MAIN: C, takeFoldChange: () => null });
const turn = (key, label) => ({ key, html: `<article class="m-turn"><div data-b="work"><button data-tb="work">${label}</button></div></article>` });
const history = turn("history", "Earlier work");
const streaming = turn("streaming", "Working");
reconcile(C.msgs, [history, streaming], { quiet: true });

const reads = [];
for (const row of C.msgs.children) {
  Object.defineProperty(row.querySelector("[data-b]"), "offsetHeight", {
    get() { reads.push(row.dataset.k); return 24; },
  });
}

const next = [history, turn("streaming", "Still working")];
const measured = foldsBefore(C, next);
assert.deepEqual(reads, ["streaming"], "only changed foldable rows should be measured");
assert.deepEqual(measured, [{ k: "streaming", parts: new Map([["b:work", 24]]) }]);

reconcile(C.msgs, next, { quiet: true });
assert.equal(C.msgs.lastElementChild.textContent, "Still working");
assert.deepEqual(foldsBefore(C, next), [], "the updated markup becomes the baseline for the next draw");
assert.deepEqual(reads, ["streaming"]);
