import assert from "node:assert/strict";
import { parseHTML } from "linkedom";

const { document } = parseHTML('<aside class="stage"><div class="stg-views"></div></aside>');
globalThis.document = document;
globalThis.matchMedia = () => ({ matches: true, addEventListener() {}, addListener() {} });

const { createKernel } = await import("../../core/kernel/index.js");
const { definePlaces } = await import("../places.js");
const { createScope } = await import("../../core/kernel/scope.js");
const { createPages } = await import("../panel/pages/pages.js");
const { pageBarHtml } = await import("../panel/pages/page-bar.js");
const { createRouter } = await import("../panel/tabs/router.js");

const K = createKernel({ warn: () => {}, log: () => {} });
definePlaces(K);
const host = document.querySelector(".stg-views");
const location = { view: "t:1", project: "p1", thread: "1" };
const log = [];
const gone = [];
const scope = createScope();
const pages = createPages({ host, scope, places: K.places, at: () => location, gone: (name) => gone.push(name) });

const box = (name) => host.querySelector(`[data-pg="${name}"]`);
const mount = (_host, at) => { log.push(["mount", at]); return () => log.push(["undo"]); };
let allowClose = false;
let closeError = null;
const files = {
  title: "Files", mount, async canClose(key) { log.push(["can close", key]); if (closeError) throw closeError; return allowClose; },
  onShow: (key, { focus }) => log.push(["show", key, focus]),
  onHide: (key) => log.push(["hide", key]), close: (key) => log.push(["close", key]),
};
pages.page("files", files);
pages.page("files", { ...files, title: "All files" });
assert.equal(K.places.entries("panel.page").filter((entry) => entry.id === "files").length, 1, "a page registered again replaces itself");
assert.equal(K.places.get("panel.page", "files").owner, "xo.shell");
assert.deepEqual(gone, [], "replacing a page doesn't close it");

pages.enter({ name: "files", key: "p1" }, { focus: true });
assert.equal(box("files").hidden, false);
assert.ok(box("files").classList.contains("stg-pg"));
assert.ok(pages.live.has("files"));
assert.equal(pages.title({ name: "files", key: "p1" }), "All files");
assert.deepEqual(log.splice(0), [["mount", { ...location, key: "p1" }], ["show", "p1", true]]);
pages.enter({ name: "files", key: "p2" }, { focus: false });
assert.deepEqual(log.splice(0), [["show", "p2", false]], "a page mounts once and is shown again");
pages.leave({ name: "files", key: "p2" });
assert.deepEqual(log.splice(0), [["hide", "p2"]]);
assert.ok(pages.live.has("files"), "out of sight, a page stays open");

let slid = false;
pages.slide(box("files"), "in", () => { slid = true; });
assert.equal(slid, true, "with reduced motion a page shows at once");

const S = { open: true, full: false, returnTo: null, tab: "files", tools: ["files"], drill: {}, keys: { files: "p2" } };
let closed = false;
const router = createRouter({
  S, model: {}, pages, host, scope, tabs: { of: () => "files" }, placeless: () => false,
  reveal() {}, close: () => { closed = true; }, changed() {},
});
assert.equal(await router.requestClose(), false);
assert.equal(closed, false, "an open page can keep the panel open");
assert.deepEqual(log.splice(0), [["can close", "p2"]]);
const failures = [];
const oldReporter = globalThis.reportError;
globalThis.reportError = (error) => failures.push(error);
try {
  closeError = new Error("close guard failed");
  assert.equal(await router.requestClose(), false);
  assert.equal(closed, false);
  assert.deepEqual(failures, [closeError], "a guard that fails keeps the panel open and is reported");
} finally {
  closeError = null;
  globalThis.reportError = oldReporter;
}
allowClose = true;
assert.equal(await router.requestClose(), true);
assert.equal(closed, true);
log.splice(0);

pages.shut({ name: "files", key: "p2" }, true);
assert.deepEqual(log.splice(0), [["hide", "p2"], ["close", "p2"]]);
assert.ok(!pages.live.has("files"));

const off = K.places.contribute("panel.page", { id: "dev.word:outline", title: "Outline", mount }, "xo.apps-host");
pages.enter({ name: "dev.word:outline", key: "one" }, { focus: false, from: { full: true } });
assert.deepEqual(log.splice(0), [["mount", { ...location, full: true, key: "one" }]]);
const outline = { name: "dev.word:outline", key: "one" };
const row = pageBarHtml({ page: outline, spec: pages.spec(outline.name), title: "Outline", inside: "Threads" });
assert.match(row, /aria-label="Back to Threads"/);
assert.match(row, />Outline<\/b>/);
assert.equal(pageBarHtml({ page: { name: "files", key: "p2" }, spec: pages.spec("files"), title: "All files", inside: null }), "",
  "a page with no ← back and no lead has no row");
off();
assert.equal(box("dev.word:outline"), null, "an app's page goes with its app");
assert.deepEqual(gone, ["dev.word:outline"]);
assert.ok(!pages.live.has("dev.word:outline"));
assert.deepEqual(log.splice(0), [["undo"]]);

scope.dispose();
assert.equal(host.children.length, 0, "retiring the pages removes their boxes");
assert.equal(K.places.get("panel.page", "files"), undefined);
assert.deepEqual(log.splice(0), [["undo"]]);
assert.equal(scope.size, 0);
console.log("panel pages: one box per page, close confirmation, and kernel registration");
