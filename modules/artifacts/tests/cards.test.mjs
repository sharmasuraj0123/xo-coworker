// node modules/artifacts/tests/cards.test.mjs: a made card is made once and then updated in place, the same nodes as its pin changes.
import assert from "node:assert/strict";
import { dom } from "../../../tests/lib/dom.mjs";

await dom(`<ul id="list"></ul>`);
const { createCards } = await import("../cards.js");

let passed = 0;
const t = (name, fn) => { try { fn(); passed++; console.log("  ok  " + name); } catch (e) { console.error("  FAIL " + name + "\n" + e.stack); process.exitCode = 1; } };

const PV = { thumbs: new Map(), texts: new Map(), failed: new Set(), previewable: () => false };
const naming = (m) => ({ label: m.title || m.name, html: m.title || m.name, file: m.name, tip: m.path, from: m.threadTitle || "Its thread" });
const { syncCards } = createCards({ PV, PROJ: (p) => p.toUpperCase(), naming });
const card = (o = {}) => ({ key: "t1|a.md", tid: "t1", project: "demo", threadTitle: "Write it", title: null, path: "a.md", name: "a.md", type: "", bytes: 2048, kind: "doc", at: Date.now() - 60_000, pinned: false, ...o });
const ul = document.getElementById("list");

t("a card is drawn once, with its name, project, kind, thread and pin", () => {
  syncCards(ul, [card()], "page");
  const li = ul.querySelector(".md-it");
  assert.equal(li.querySelector("[data-made-file]").dataset.madeFile, "t1|a.md");
  assert.match(li.querySelector(".md-meta > span").textContent, /^DEMO · Document · /);
  assert.equal(li.querySelector("[data-made-go]").dataset.madeGo, "t:t1");
  assert.equal(li.querySelector("[data-made-pin]").getAttribute("aria-pressed"), "false");
});
t("pinning it updates the same node in place: its pin and its class change, nothing is drawn anew", () => {
  const li = ul.querySelector(".md-it"), open = li.querySelector(".md-open"), pin = li.querySelector(".md-pin");
  syncCards(ul, [card({ pinned: true })], "page");
  assert.equal(ul.querySelector(".md-it"), li);
  assert.equal(li.querySelector(".md-open"), open);
  assert.equal(li.querySelector(".md-pin"), pin);
  assert.equal(pin.getAttribute("aria-pressed"), "true");
  assert.ok(li.classList.contains("is-pin"));
});
t("a gone file's card says it's no longer available, in place of its kind", () => {
  const page = document.createElement("ul");
  syncCards(page, [card({ exists: false })], "page");
  assert.ok(page.querySelector(".md-it").classList.contains("is-gone"));
  assert.match(page.querySelector(".md-meta > span").textContent, /^DEMO · No longer available · /);
});
t("a Space item's card can be taken off the list beside its pin; a file of this browser's only has the pin", () => {
  const page = document.createElement("ul");
  syncCards(page, [card({ exists: false, server: true, key: "made_1" })], "page");
  const rm = page.querySelector("[data-made-remove]");
  assert.equal(rm.dataset.madeRemove, "made_1");
  assert.equal(rm.getAttribute("aria-label"), "Remove a.md from Artifacts");
  assert.ok(page.querySelector("[data-made-pin]"));
  syncCards(page, [card({ kind: "link", server: true, key: "made_2", name: "Book", path: "https://book.example.dev" })], "page");
  const x = page.querySelector("[data-made-remove]");
  assert.equal(x.dataset.madeRemove, "made_2", "a link can go too");
  syncCards(page, [card({ kind: "link", server: true, key: "made_2", name: "Book", path: "https://book.example.dev", removing: Date.now() + 6000 })], "page");
  assert.equal(page.querySelector("[data-made-undo]"), x, "removed: the same button is its Undo, so focus stays");
  assert.equal(page.querySelector("[data-made-remove]"), null);
  assert.match(page.querySelector(".md-meta > span").textContent, /Removed from the list/);
  const local = document.createElement("ul");
  syncCards(local, [card({ exists: false })], "page");
  assert.equal(local.querySelector("[data-made-remove]"), null);
  assert.ok(local.querySelector("[data-made-pin]"));
});
t("a deployed app's card says Deployed in place of Link", () => {
  const page = document.createElement("ul");
  syncCards(page, [card({ kind: "link", source: "deploy", name: "Harness book", path: "https://book.example.dev", url: "https://book.example.dev" })], "page");
  assert.match(page.querySelector(".md-meta > span").textContent, /^DEMO · Deployed · /);
  assert.equal(page.querySelector(".md-ext").textContent, "book.example.dev");
});
t("on Home's strip a card names its project instead of its kind; on the page every card keeps a from line", () => {
  const home = document.createElement("ul"), page = document.createElement("ul");
  syncCards(home, [card({ tid: null })], true);
  assert.match(home.querySelector(".md-meta > span").textContent, /^DEMO · /);
  syncCards(page, [card({ tid: null })], "page");
  assert.ok(page.querySelector(".md-from.is-none"), "an empty from line keeps every card one height");
});
t("the gallery and Home show image previews inside the well", () => {
  const image = card({ key: "preview", name: "preview.png", kind: "image" });
  PV.thumbs.set(image.key, "blob:preview");
  for (const where of ["page", true]) {
    const row = document.createElement("ul");
    syncCards(row, [image], where);
    const preview = row.querySelector(".md-th.has-well .md-well img.md-pic");
    assert.equal(preview?.getAttribute("src"), "blob:preview");
  }
});
t("a link with no parseable URL keeps its link label", () => {
  const row = document.createElement("ul");
  syncCards(row, [card({ kind: "link", url: "not a URL" })], "page");
  assert.equal(row.querySelector(".md-ext")?.textContent, "link");
});
console.log(`\n${passed} passed`);
