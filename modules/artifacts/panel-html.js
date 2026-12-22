// @ts-check

// The panel's Artifacts tab as markup: cards, rows, sets by thread, and one thing open with its facts.

import { esc } from "../../core/platform/index.js";
import { clock, dayOf } from "../../core/platform/time.js";
import { fmtSize, typeWord } from "../../core/services/media/attachment-rules.js";
import { gitState } from "../../core/services/git-state.js";
import { ICON } from "../../core/ui/icons/names.js";
import { undoRingHtml } from "../../core/ui/undo-ring.js";
import { fileIcon } from "../../core/ui/icons/fileicons.js";
import { KIND_IC } from "./cards.js";
import { madeNaming } from "./made.js";
import { GONE_WORD, isDeployed, isGone } from "./model.js";
import { CHIPS, WORD, ageOf, isCard, setsOf, whereOf } from "./panel-view.js";

/** @import { Made, TabPreviews } from "./types.d.ts" */

/** @import { MadeSet, TabGroup } from "./panel-view.js" */

/** @typedef {{ id: string, all: boolean, now: number }} SetOpts */

/** @typedef {{ moreOpen: boolean, all: boolean, now: number }} OpenOpts */

/** This thread shows its first few cards and rows, a gallery day a few more, a day its latest threads, then "Show N more". */
const CAP = { cards: 6, rows: 4, gallery: 8, sets: 5, setRows: 3, strip: 4 };

/** @param {Made} m */
const iconOf = (m) => (isCard(m) ? fileIcon(m.name || m.path) : KIND_IC[m.kind]);

/** A long path keeps its end, where the file's name is: "…/panel-build/fixes-2.png". @param {string} path */
function tailPath(path, max = 38) {
  if (path.length <= max) return path;
  const parts = path.split("/");
  let tail = /** @type {string} */ (parts.pop());
  while (parts.length && tail.length + parts[parts.length - 1].length + 3 <= max) tail = `${parts.pop()}/${tail}`;
  return tail.length + 2 <= max ? `…/${tail}` : `…${path.slice(1 - max)}`;
}

/** @param {string | null | undefined} url */
function hostOf(url) {
  try { return new URL(url || "").host; } catch (error) { if (error instanceof TypeError) return ""; throw error; }
}

/** A row's kind, and what a link or branch adds to it: its site, its commits. @param {Made} m */
function kindLine(m) {
  if (isGone(m)) return GONE_WORD;
  if (m.kind === "link") return [isDeployed(m) ? "Deployed" : WORD.link, hostOf(m.url)].filter(Boolean).join(" · ");
  if (m.kind === "branch") return [WORD.branch, gitState(m.git).word].filter(Boolean).join(" · ");
  return WORD[m.kind];
}

/** @param {Made} m @param {boolean} age @param {number} now */
const metaLine = (m, age, now) => esc([kindLine(m), age ? ageOf(m.at, now) : ""].filter(Boolean).join(" · "));

/** What a card or a filmstrip shows of a thing: its picture, its first lines, else its icon. @param {TabPreviews} PV @param {Made} m */
function previewHtml(PV, m) {
  if (m.kind === "image") {
    const url = PV.thumbs.get(m.key);
    if (url) return `<img class="pa-img" src="${esc(url)}" alt="" decoding="async">`;
  } else {
    const p = PV.texts.get(m.key);
    if (p?.kind === "doc") return `<span class="pa-doc">${p.title ? `<b>${esc(p.title)}</b>` : ""}${esc(p.text)}</span>`;
    if (p) return `<span class="pa-code">${p.lines.map((line) => esc(line) || " ").join("\n")}</span>`;
  }
  return `<span class="pa-ic" aria-hidden="true">${iconOf(m)}</span>`;
}

/** @param {TabPreviews} PV @param {Made} m @param {number} now */
function cardHtml(PV, m, now) {
  const n = madeNaming(m, 40), pin = m.pinned ? `<span class="pa-pin" aria-label="Pinned">${ICON.pin}</span>` : "";
  return `<li class="pa-c${isGone(m) ? " is-gone" : ""}" data-key="c:${esc(m.key)}"><button type="button" class="pa-cb" ` +
    `data-art-open="${esc(m.key)}" title="${esc(n.tip)}"><span class="pa-pv k-${m.kind}">${previewHtml(PV, m)}</span>` +
    `<span class="pa-n">${n.html}</span><span class="pa-m">${pin}${metaLine(m, true, now)}</span></button></li>`;
}

/** @param {TabPreviews} PV @param {Made} m @param {{ age: boolean, now: number }} opts */
function rowHtml(PV, m, { age, now }) {
  const n = madeNaming(m, 40), url = m.kind === "image" ? PV.thumbs.get(m.key) : "";
  const tile = url ? `<img class="pa-img" src="${esc(url)}" alt="" decoding="async">` : iconOf(m);
  return `<li class="pa-r${isGone(m) ? " is-gone" : ""}" data-key="r:${esc(m.key)}"><button type="button" class="pa-rb" ` +
    `data-art-open="${esc(m.key)}" title="${esc(n.tip)}"><span class="pa-t" aria-hidden="true">${tile}</span>` +
    `<span class="pa-rx"><span class="pa-n">${n.html}</span><span class="pa-m">${metaLine(m, age, now)}</span></span></button></li>`;
}

/** A set: pictures in a strip of four, the last "+N" if more. @param {TabPreviews} PV @param {MadeSet} set @param {SetOpts} opts */
function setHtml(PV, set, { id, all, now }) {
  const pics = set.items.filter((m) => m.kind === "image"), rest = set.items.filter((m) => m.kind !== "image");
  const fit = all || pics.length <= CAP.strip ? pics : pics.slice(0, CAP.strip - 1);
  const strip = fit.map((m) => `<li data-key="f:${esc(m.key)}"><button type="button" class="pa-f" data-art-open="${esc(m.key)}" ` +
    `title="${esc(madeNaming(m).tip)}" aria-label="${esc(madeNaming(m).label)}">${previewHtml(PV, m)}</button></li>`).join("");
  const more = pics.length - fit.length;
  const plus = more ? `<li data-key="f:+"><button type="button" class="pa-f is-more" data-art-set="${esc(id)}" ` +
    `aria-label="Show ${more} more from ${esc(set.title)}">+${more}</button></li>` : "";
  const rows = all ? rest : rest.slice(0, CAP.setRows), left = rest.length - rows.length;
  const tail = left ? `<li class="pa-r" data-key="r:+"><button type="button" class="pa-rb is-more" data-art-set="${esc(id)}">` +
    `<span class="pa-t" aria-hidden="true"></span><span class="pa-rx"><span class="pa-m">${left} more</span></span></button></li>` : "";
  return `<li class="pa-s" data-key="s:${esc(id)}"><p class="pa-sh"><span class="pa-st">${esc(set.title)}</span>` +
    `<span class="pa-sa">${esc(ageOf(set.at, now))}</span></p>` +
    (strip || plus ? `<ul class="pa-strip">${strip}${plus}</ul>` : "") +
    (rows.length ? `<ul class="pa-rows">${rows.map((m) => rowHtml(PV, m, { age: false, now })).join("")}${tail}</ul>` : "") + `</li>`;
}

/** A group's head folds it. @param {string} k @param {string} word @param {number} n @param {boolean} open */
const headHtml = (k, word, n, open) => `<h3 class="pa-h"><button type="button" class="tg-b" data-art-fold="${esc(k)}" ` +
  `aria-expanded="${open}"><span class="tg-w">${esc(word)}</span><span class="fr-n">${n}</span>` +
  `<span class="tg-ch" aria-hidden="true">${ICON.chevron}</span></button></h3>`;

/** @param {string} k @param {number} n */
const moreHtml = (k, n) => n > 0
  ? `<button type="button" class="tg-b tg-more pa-more" data-art-more="${esc(k)}">Show ${n} more</button>` : "";

/** @param {TabPreviews} PV @param {TabGroup} group @param {{ folded: boolean, all: boolean, open: Set<string>, now: number }} opts */
export function groupHtml(PV, group, { folded, all, open, now }) {
  const head = headHtml(group.k, group.word, group.items.length, !folded);
  if (folded) return `<section class="pa-grp" data-key="g:${esc(group.k)}">${head}</section>`;
  let body = "", left = 0;
  if (group.as === "cards") {
    const cards = group.items.filter(isCard), rows = group.items.filter((m) => !isCard(m));
    const capCards = all ? cards.length : group.k === "here" || group.k === "pinned" ? CAP.cards : CAP.gallery;
    const showCards = cards.slice(0, capCards), showRows = rows.slice(0, all ? rows.length : CAP.rows);
    left = cards.length - showCards.length + rows.length - showRows.length;
    body = (showCards.length ? `<ul class="pa-cards">${showCards.map((m) => cardHtml(PV, m, now)).join("")}</ul>` : "") +
      (showRows.length ? `<ul class="pa-rows">${showRows.map((m) => rowHtml(PV, m, { age: true, now })).join("")}</ul>` : "");
  } else {
    const sets = setsOf(group.items), show = all ? sets : sets.slice(0, CAP.sets);
    left = sets.slice(show.length).reduce((n, set) => n + set.items.length, 0);
    body = `<ul class="pa-sets">${show.map((set) => {
      const id = `${group.k}:${set.tid}`;
      return setHtml(PV, set, { id, all: open.has(id), now });
    }).join("")}</ul>`;
  }
  return `<section class="pa-grp" data-key="g:${esc(group.k)}">${head}${body}${moreHtml(group.k, left)}</section>`;
}

/** @param {string} chip */
export const chipsHtml = (chip) => CHIPS.map(([k, word]) =>
  `<button type="button" class="pa-chip" role="radio" aria-checked="${k === chip}" data-art-chip="${k}">${word}</button>`).join("");

/** One thing open in the panel. @param {TabPreviews} PV @param {Made} m @param {Made[]} siblings @param {OpenOpts} opts */
export function openHtml(PV, m, siblings, { moreOpen, all, now }) {
  const n = madeNaming(m, 48), at = siblings.findIndex((x) => x.key === m.key), others = siblings.filter((x) => x.key !== m.key);
  const step = (/** @type {number} */ by, /** @type {string} */ icon, /** @type {string} */ word) => {
    const to = siblings[at + by];
    return `<button type="button" class="pa-nv" data-art-step="${by}" aria-label="${word}"${to ? ` title="${esc(madeNaming(to).label)}"`
      : " disabled"}>${icon}</button>`;
  };
  const nav = siblings.length > 1 ? `<span class="pa-i">${at + 1} of ${siblings.length}</span>${step(-1, ICON.back, "Previous")}` +
    `${step(1, ICON.right, "Next")}` : "";
  // a file says where it is in its project, which is short; its copy button copies the whole path, which a terminal needs
  const shownWhere = tailPath(isCard(m) && m.rel ? m.rel : whereOf(m));
  const facts = [
    m.tid ? `<dt>Made by</dt><dd><button type="button" class="pa-lk" data-made-go="t:${esc(m.tid)}" title="Open the thread that made it">` +
      `${esc(n.from)}</button></dd>` : "",
    m.at ? `<dt>When</dt><dd>${esc(`${dayOf(m.at, now)}, ${clock(m.at)}`)}</dd>` : "",
    `<dt>Where</dt><dd class="pa-where"><span class="pa-path" title="${esc(whereOf(m))}">${esc(shownWhere)}</span>` +
      `<button type="button" class="pa-cp" data-art-copy="${esc(m.key)}" aria-label="Copy where it is" title="Copy">` +
      `${ICON.copy}</button></dd>`,
  ].join("");
  const sort = m.removing ? ["Removed from the list"]
    : isGone(m) ? [GONE_WORD] : isCard(m) ? [WORD[m.kind], typeWord(m.type, m.name), fmtSize(m.bytes)] : [kindLine(m)];
  const openWord = m.kind === "branch" ? "Open its thread" : m.kind === "link" ? "Open link" : "Open";
  const actions = `<button type="button" class="stg-pill" data-made-file="${esc(m.key)}"${isGone(m) ? " disabled" : ""}>` +
    `${m.kind === "branch" ? ICON.threadOne : ICON.out}<span>${openWord}</span></button>` +
    `<button type="button" class="stg-pill" data-made-pin="${esc(m.key)}" aria-pressed="${m.pinned}">${ICON.pin}` +
    `<span>${m.pinned ? "Unpin" : "Pin"}</span></button>` +
    (m.removing ? `<button type="button" class="stg-pill" data-key="rm:${esc(m.key)}" data-made-undo="${esc(m.key)}" ` +
      `title="Put it back on the list">` +
      `${undoRingHtml(m.removing)}<span>Undo</span></button>`
      : m.server ? `<button type="button" class="stg-pill" data-key="rm:${esc(m.key)}" data-made-remove="${esc(m.key)}" ` +
      `title="Takes it off this list; the file stays">${ICON.close}` +
      `<span>Remove from list</span></button>` : "");
  const rows = all ? others : others.slice(0, CAP.cards);
  const more = others.length ? `<section class="pa-grp" data-key="g:open-more">${headHtml("open-more", "More from this thread",
    others.length, moreOpen)}${moreOpen ? `<ul class="pa-rows">${rows.map((x) => rowHtml(PV, x, { age: true, now })).join("")}</ul>` +
    moreHtml("open-more", others.length - rows.length) : ""}</section>` : "";
  return `<div class="pa-open" data-key="open:${esc(m.key)}"><div class="pa-back"><button type="button" class="pa-bk" data-art-back>` +
    `${ICON.back}<span>Artifacts</span></button>${nav}</div>` +
    `<div class="pa-big k-${m.kind}">${previewHtml(PV, m)}</div>` +
    `<h3 class="pa-tt">${esc(n.label)}</h3><p class="pa-m">${esc(sort.filter(Boolean).join(" · "))}</p>` +
    `<dl class="pa-facts">${facts}</dl><div class="pa-acts">${actions}</div>${more}</div>`;
}
