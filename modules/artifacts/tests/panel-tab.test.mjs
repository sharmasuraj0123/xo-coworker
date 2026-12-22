// @ts-check
import assert from "node:assert/strict";
import { dom } from "../../../tests/lib/dom.mjs";

const { document, window } = await dom(`<div class="stg-v"><div id="host"></div></div>`);
Object.assign(globalThis, { CSS: { escape: (/** @type {string} */ s) => s.replace(/["\\]/g, "\\$&") } });
const { tabGroups, setsOf, ageOf, CHIPS } = await import("../panel-view.js");
const { createArtifactsTab } = await import("../panel-tab.js");

let passed = 0;
/** @param {string} name @param {() => unknown} fn */
const t = async (name, fn) => { try { await fn(); passed++; console.log("  ok  " + name); } catch (e) { console.error("  FAIL " + name + "\n" + e.stack); process.exitCode = 1; } };

const NOW = new Date(2026, 11, 18, 15, 0).getTime(), H = 3600000, D = 24 * H;
/** @param {string} key @param {Partial<import("../types.d.ts").Made>} m @returns {import("../types.d.ts").Made} */
const made = (key, m) => ({ key, tid: "t1", project: "p", threadTitle: "Panel work", title: null, path: `docs/${key}`, name: key, type: "",
  bytes: null, kind: "doc", at: NOW - H, pinned: false, ...m });
const items = [
  made("a.png", { kind: "image", at: NOW - 2 * 60000, rel: ".xo/worktrees/thread-cmsg_f580d0c4da164632/docs/panel-build/a.png" }),
  made("plan.md", { at: NOW - 2 * H, path: "/work/p/docs/plan.md", rel: "docs/plan.md" }),
  made("feat/x", { kind: "branch", at: NOW - 3 * H }),
  made("b.png", { kind: "image", tid: "t2", threadTitle: "Redesign", at: NOW - 30 * 60000 }),
  made("c.png", { kind: "image", tid: "t2", threadTitle: "Redesign", at: NOW - 40 * 60000 }),
  made("site.html", { kind: "page", tid: "t3", threadTitle: "Research", at: NOW - D - H, pinned: true }),
  made("old.json", { kind: "data", tid: "t3", threadTitle: "Research", at: NOW - 3 * D }),
  made("PR", { kind: "link", tid: "t4", threadTitle: "Release", at: NOW - 20 * D, url: "https://github.com/x/y/pull/4" }),
];
/** @param {ReturnType<typeof tabGroups>} groups */
const shape = (groups) => groups.map((g) => [g.k, g.as, g.items.map((m) => m.key)]);

await t("on a thread, its own things come first as cards, then the rest by the thread that made them", () => {
  const groups = tabGroups(items, { tid: "t1", now: NOW });
  assert.deepEqual(shape(groups), [
    ["here", "cards", ["a.png", "plan.md", "feat/x"]],
    ["earlier", "sets", ["b.png", "c.png", "site.html", "old.json", "PR"]],
  ]);
  assert.deepEqual(setsOf(groups[1].items).map((s) => [s.title, s.items.length]), [["Redesign", 2], ["Research", 2], ["Release", 1]]);
});
await t("on the project, Pinned leads, then Today, Yesterday, This week and Earlier", () => {
  assert.deepEqual(shape(tabGroups(items, { tid: null, now: NOW })), [
    ["pinned", "cards", ["site.html"]],
    ["today", "sets", ["a.png", "plan.md", "feat/x", "b.png", "c.png"]],
    ["week", "sets", ["old.json"]],
    ["older", "sets", ["PR"]],
  ]);
});
await t("a chip keeps its kinds: Images is a gallery by day, Docs holds pages and data, and code and branches have no chip", () => {
  assert.deepEqual(shape(tabGroups(items, { tid: "t1", chip: "image", now: NOW })), [["today", "cards", ["a.png", "b.png", "c.png"]]]);
  assert.deepEqual(tabGroups(items, { tid: "t1", chip: "doc", now: NOW }).flatMap((g) => g.items.map((m) => m.key)), ["plan.md", "site.html", "old.json"]);
  assert.deepEqual(CHIPS.map(([k]) => k), ["all", "image", "doc", "link"]);
});
await t("search finds a thing by the thread that made it", () => {
  assert.deepEqual(tabGroups(items, { tid: "t1", q: "redesign", now: NOW }).flatMap((g) => g.items.map((m) => m.key)), ["b.png", "c.png"]);
});
await t("a thing that's gone says it's no longer available, dimmed, and can't be opened", async () => {
  const { groupHtml, openHtml } = await import("../panel-html.js");
  const gone = made("old.md", { exists: false });
  const PV = { thumbs: new Map(), texts: new Map(), loadThumbs() {}, loadTexts() {} };
  const card = groupHtml(PV, { k: "here", word: "This thread", as: "cards", items: [gone] }, { folded: false, all: false, open: new Set(), now: NOW });
  assert.match(card, /class="pa-c is-gone"/);
  assert.match(card, /No longer available · 1h/);
  const open = openHtml(PV, gone, [gone], { moreOpen: false, all: false, now: NOW });
  assert.match(open, /<p class="pa-m">No longer available<\/p>/);
  assert.match(open, /data-made-file="old.md" disabled/);
  assert.ok(!/data-made-remove/.test(open), "only a Space item can be removed");
  const fromSpace = openHtml(PV, { ...gone, server: true, goneAt: "2026-12-17T10:00:00Z", exists: true }, [gone], { moreOpen: false, all: false, now: NOW });
  assert.match(fromSpace, /data-made-remove="old.md"[^>]*>[^]*Remove from list/);
  assert.match(fromSpace, /<p class="pa-m">No longer available<\/p>/);
});
await t("a deployed app is a link that says Deployed, with its address", async () => {
  const { groupHtml } = await import("../panel-html.js");
  const PV = { thumbs: new Map(), texts: new Map(), loadThumbs() {}, loadTexts() {} };
  const app = made("Harness book", { kind: "link", source: "deploy", url: "https://book.example.dev/" });
  const html = groupHtml(PV, { k: "here", word: "This thread", as: "cards", items: [app] }, { folded: false, all: false, open: new Set(), now: NOW });
  assert.match(html, /<span class="pa-n">Harness book<\/span><span class="pa-m">Deployed · book.example.dev · 1h<\/span>/);
});
await t("an age is as short as a meta line allows", () => {
  assert.deepEqual([ageOf(NOW - 4 * 60000, NOW), ageOf(NOW - 2 * H, NOW), ageOf(NOW - D - H, NOW)], ["4m", "2h", "Yesterday"]);
});

/** @type {import("../types.d.ts").Made[][]} */
const thumbsAsked = [];
const host = /** @type {HTMLElement} */ (document.getElementById("host"));

// the tab reads the clock, so it sees the fixtures on the day they were made
Date.now = () => NOW;

const tab = createArtifactsTab({
  madeOf: () => items, projectOf: () => "p", threadOf: (v) => (v === "t:t1" ? "t1" : null), announce() {},
  previews: { thumbs: new Map([["a.png", "blob:a"]]), texts: new Map(), loadThumbs: (list) => thumbsAsked.push(list), loadTexts() {} },
});
const panel = tab.mount(host);

/** @param {string} sel */
const click = (sel) => host.querySelector(sel)?.dispatchEvent(new window.Event("click", { bubbles: true }));

/** @param {string} sel */
const texts = (sel) => [...host.querySelectorAll(sel)].map((el) => el.textContent);

await t("the tab draws this thread's cards, its branch as a row, and the rest as sets", () => {
  panel.paint("t:t1");
  assert.deepEqual(texts(".pa-h .tg-w"), ["This thread", "Earlier"]);
  assert.deepEqual(texts(".pa-cards .pa-n"), ["a.png", "plan.md"]);
  assert.deepEqual(texts(".pa-grp:first-child .pa-rows .pa-n"), ["feat/x"]);
  assert.deepEqual(texts(".pa-st"), ["Redesign", "Research", "Release"]);
  assert.equal(host.querySelector(".pa-cards img")?.getAttribute("src"), "blob:a");
  assert.ok(thumbsAsked.at(-1)?.some((m) => m.key === "b.png"), "a set's pictures are read as they're drawn");
});
await t("a chip narrows the tab, and says which is on", () => {
  click('[data-art-chip="image"]');
  assert.equal(host.querySelector('[aria-checked="true"]')?.textContent, "Images");
  assert.deepEqual(texts(".pa-cards .pa-n"), ["a.png", "b.png", "c.png"]);
  click('[data-art-chip="all"]');
});
await t("a thing opens in the panel with its facts, steps through its thread, and Back returns to it", () => {
  click('[data-art-open="plan.md"]');
  assert.equal(/** @type {HTMLElement} */ (host.querySelector(".pa-q")).hidden, true);
  assert.equal(host.querySelector(".pa-tt")?.textContent, "plan.md");
  assert.deepEqual(texts(".pa-facts dt"), ["Made by", "When", "Where"]);
  assert.equal(host.querySelector(".pa-path")?.textContent, "docs/plan.md", "Where is short: the file's place in its project");
  assert.equal(host.querySelector(".pa-path")?.getAttribute("title"), "/work/p/docs/plan.md");
  assert.equal(host.querySelector(".pa-i")?.textContent, "2 of 3");
  assert.equal(host.querySelector("[data-made-file]")?.getAttribute("data-made-file"), "plan.md");
  click('[data-art-step="1"]');
  assert.equal(host.querySelector(".pa-tt")?.textContent, "feat/x");
  assert.equal(host.querySelector('[data-art-step="1"]')?.hasAttribute("disabled"), true);
  click("[data-art-back]");
  assert.equal(/** @type {HTMLElement} */ (host.querySelector(".pa-q")).hidden, false);
  assert.equal(document.activeElement?.getAttribute("data-art-open"), "feat/x");
});
await t("moving to another place closes what was open", () => {
  click('[data-art-open="a.png"]');
  assert.equal(host.querySelector(".pa-path")?.textContent, "…/docs/panel-build/a.png", "a long Where keeps the file's name");
  panel.paint("project:p");
  assert.equal(host.querySelector(".pa-open"), null);
  assert.deepEqual(texts(".pa-h .tg-w"), ["Pinned", "Today", "This week", "Earlier"]);
});
console.log(`${passed} panel tab tests passed`);
