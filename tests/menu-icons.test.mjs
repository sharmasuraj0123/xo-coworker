// @ts-check

// A menu's labels start on one line only when every row leads with an icon: a row without one starts further left.
import assert from "node:assert/strict";
import { test } from "node:test";
import { dom, settle } from "./lib/dom.mjs";

const { document, window } = await dom('<aside></aside><section id="viewer"></section><div id="box"></div>');
const box = document.getElementById("box");
assert.ok(box);
class MouseEvent extends window.Event { detail = 1; }
Object.assign(globalThis, { MouseEvent, innerWidth: 1280, innerHeight: 800 });

/** @param {Element | null} el */
const click = (el) => { assert.ok(el); el.dispatchEvent(new MouseEvent("click", { bubbles: true })); };

/** Each row's words, and whether an icon comes before them. @param {Element} root */
const rowsOf = (root) => [...root.querySelectorAll('[role="menuitem"], [role="menuitemradio"]')]
  .map((row) => ({ words: row.textContent.trim(), led: row.firstElementChild?.localName === "svg" }));

/** @param {Element} root @param {string[]} expected some rows it must have, so an empty menu can't pass */
function everyRowLeads(root, expected) {
  const rows = rowsOf(root);
  for (const words of expected) assert.ok(rows.some((row) => row.words.startsWith(words)), `${words} is in the menu`);
  assert.deepEqual(rows.filter((row) => !row.led).map((row) => row.words), []);
}

test("the thread menu, with everything it can offer", async () => {
  const { createThreadMenu } = await import("../modules/threads/menu.js");
  const menu = createThreadMenu({
    panelThreads: () => [], SH: { enabled: true }, isBusy: () => true, movable: () => true,
  });
  const thread = /** @type {never} */ ({ id: "t", project: "p", title: "T", branch: "b", label: "Work", canDelete: true });
  for (const where of ["main", "page"]) {
    box.innerHTML = menu(thread, where);
    everyRowLeads(box, ["Rename", "Change label", "Remove the label", "Stop", "Delete thread"]);
  }
});

test("a runtime's menu", async () => {
  const { rowHtml } = await import("../modules/runtimes/rows.js");
  const lifecycle = { name: "codex", state: "ready", installed: true, signed_in: true, actions: ["update", "sign_in", "sign_out", "uninstall"] };
  box.innerHTML = rowHtml(/** @type {never} */ ({ name: "codex", health: {}, lifecycle }), { menuOpen: true });
  everyRowLeads(box, ["Update", "Sign in again", "Sign out", "Uninstall"]);
});

test("the file viewer's menu, with what folds into it when it's narrow", async () => {
  const { createViewerHead } = await import("../modules/files/viewer-head.js");
  const data = { kind: "", content: "x" };
  const V = { file: { name: "a", path: "a", project: "p", rel: "a" }, tabs: [], menu: true, data };
  const { head } = createViewerHead(/** @type {never} */ ({
    V, el: box, doc: () => null, canSave: () => true, chg: () => ({ file: {} }), showsDiff: () => false, runsCode: () => true,
    ask: { file() {}, target: () => "the agent" },
  }));
  for (const [kind, words] of [["markdown", "Page"], ["html", "Preview"], ["image", "Actual size"]]) {
    data.kind = kind;
    box.innerHTML = head();
    everyRowLeads(box, ["Ask about this", "Runs code", words, "Copy"]);
  }
});

test("the page editor's More menu", async () => {
  const { insertBar } = await import("../modules/files/markdown-insert-bar.js");
  const { EditorState } = await import("../vendor/codemirror/cm.js");
  /** @type {(view: unknown) => { dom: HTMLElement, destroy(): void }} */
  let make = () => assert.fail("the bar registers its panel");
  insertBar(/** @type {never} */ ({ showPanel: { of: (/** @type {typeof make} */ panel) => { make = panel; } } }));
  const panel = make({ state: EditorState.create({ doc: "Words" }), focus() {}, dispatch() {} });
  box.replaceChildren(panel.dom);
  click(box.querySelector('[data-tool="more"]'));
  everyRowLeads(box, ["Divider", "Formula", "Footnote", "Table of contents"]);
  panel.destroy();
});

test("a file's and a folder's menu in Files", async () => {
  const { api } = await import("../core/platform/api.js");
  const { createFiles } = await import("../modules/files/files.js");
  api.projectTree = /** @type {never} */ (async () => ({ dirs: [{ name: "docs", relative_path: "docs" }], files: [{ name: "a.md", relative_path: "a.md" }] }));
  const host = document.querySelector("aside");
  assert.ok(host);
  const files = createFiles(/** @type {never} */ ({
    world: { state: { projects: [{ id: "p" }], threads: [] }, thread: () => null },
    viewer: { hasFile: false }, isBusy: () => false, PROJ: String, go() {}, paths: { of: () => ({ via: "paths" }) },
  }));
  const dispose = files.mount(host);
  files.show("p:p");
  await settle();
  for (const [row, words] of [['[data-fl-dir="docs"]', "New folder"], ['[data-fl-file="a.md"]', "Copy path"]]) {
    host.querySelector(row)?.dispatchEvent(new window.Event("pointerover", { bubbles: true }));
    click(host.querySelector("[data-fl-more]"));
    const menu = document.querySelector(".fl-menu");
    assert.ok(menu);
    everyRowLeads(menu, ["Rename or move", "Delete", words]);
    click(host.querySelector("[data-fl-more]"));
  }
  dispose();
});
