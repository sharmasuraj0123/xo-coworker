import assert from "node:assert/strict";
import { dom } from "../../../tests/lib/dom.mjs";
import { mount, loadCM } from "../editor.js";

const { document, window } = await dom('<main class="vw-doc is-page"></main>');
window.requestAnimationFrame = () => 1;
window.cancelAnimationFrame = () => {};
globalThis.MutationObserver = window.MutationObserver;
document.getSelection = () => null;
document.hasFocus = () => false;

const text = "```sh\nfirst command\nsecond command\n```\n\n## Next heading\n\n- One item\n- Next item";
const doc = { kind: "markdown" };
const docs = { textOf: () => text, attach() {} };
const host = document.querySelector("main");
const handle = await mount(host, { docs, doc, name: "notes.md", page: true });
const { view } = handle;
const { EditorSelection } = await loadCM();
const selectedText = () => [...host.querySelectorAll(".cm-md-selection")].map((node) => node.textContent);
const overlay = () => host.querySelector(".cm-selectionLayer");

try {
  assert.ok(!overlay(), "Page mode avoids the whole-row selection overlay");
  view.dispatch({ selection: { anchor: text.indexOf("command"), head: text.indexOf("##") } });
  assert.deepEqual(selectedText(), ["command", "second command", "```"], "selection paints text through the closing fence and stops before the heading");
  view.dispatch({ selection: { anchor: text.indexOf("One item"), head: text.indexOf("- Next item") } });
  assert.deepEqual(selectedText(), ["One item"], "a newline endpoint does not paint text in the next item");
  view.dispatch({ selection: EditorSelection.create([EditorSelection.range(6, 11), EditorSelection.range(20, 26)]) });
  assert.deepEqual(selectedText(), ["first", "second"], "multiple inactive selections retain individual highlights");

  const selection = view.state.selection;
  handle.setPage(false);
  assert.ok(overlay(), "Source uses the editor's selection overlay");
  assert.ok(view.state.selection.eq(selection));
  handle.showVersion(text);
  assert.ok(overlay(), "historical versions use the active mode");
  handle.setPage(true);
  assert.ok(!overlay(), "read-only pages use text selection");
  handle.showVersion(null);
  assert.ok(!overlay(), "the live editor returns in the active mode");
  assert.ok(view.state.selection.eq(selection));
} finally {
  handle.destroy();
}
