// @ts-check

// The panel's Artifacts tab: what this thread made, then what its project made before, with a filter over both.

import { esc, since } from "../../core/platform/index.js";
import { ICON } from "../../core/ui/icons/names.js";
import { fileIcon } from "../../core/ui/icons/fileicons.js";
import { redraw } from "../../core/ui/redraw.js";
import { KIND_IC } from "./cards.js";
import { madeNaming } from "./made.js";

/** @import { ArtifactsTabDeps, Made } from "./types.d.ts" */

/** Earlier shows its latest few, then "Show N more". */
const EARLIER = 10;

/** @param {Made} m */
const iconOf = (m) => m.kind === "link" || m.kind === "branch" ? KIND_IC[m.kind] : fileIcon(m.name || m.path);

/** @param {Made} m */
function rowHtml(m) {
  const n = madeNaming(m, 40), gone = m.exists === false;
  return `<li><button type="button" class="stg-r${gone ? " is-gone" : ""}" data-made-file="${esc(m.key)}" title="${esc(n.tip)}">` +
    `<span class="stg-ri" aria-hidden="true">${iconOf(m)}</span><span class="stg-rn">${n.html}</span>` +
    `<span class="stg-rt">${esc(since(m.at))}</span></button></li>`;
}

/** A group's head folds it; "Show N more" under Earlier's first few. @param {string} attr @param {string} words */
const headHtml = (attr, words, more = false) => `<li class="tg-h"><button type="button" class="tg-b${more ? " tg-more" : ""}" ` +
  `${attr}>${words}<span class="tg-ch" aria-hidden="true">${ICON.chevron}</span></button></li>`;

/** @param {Made} m @param {string[]} words */
const matches = (m, words) => {
  const text = `${m.title || ""} ${m.name} ${m.path}`.toLowerCase();
  return words.every((word) => text.includes(word));
};

/** @param {ArtifactsTabDeps} deps */
export function createArtifactsTab({ madeOf, projectOf, threadOf }) {
  return {
    id: "artifacts", title: "Artifacts",
    /** @param {HTMLElement} host */
    mount(host) {
      host.innerHTML = `<div class="tg-q"><label class="tg-qf">${ICON.search}<input type="search" data-art-q ` +
        `placeholder="Search artifacts" aria-label="Search artifacts by name or path" autocomplete="off" spellcheck="false">` +
        `</label></div>`;
      const field = /** @type {HTMLInputElement} */ (host.querySelector("[data-art-q]"));
      const box = host.appendChild(document.createElement("div"));
      box.className = "tg-box";
      let view = "", more = false;
      const folds = /** @type {Record<string, boolean>} */ ({});

      /** @param {string} v */
      function groups(v) {
        const tid = threadOf(v), q = field.value.trim().toLowerCase(), words = q ? q.split(/\s+/) : [];
        const all = madeOf(projectOf(v)).filter((m) => !words.length || matches(m, words));
        if (!tid) return { q, list: [{ k: "all", word: "Recent", rows: all }] };
        return { q, list: [
          { k: "here", word: "This thread", rows: all.filter((m) => m.tid === tid) },
          { k: "earlier", word: "Earlier", rows: all.filter((m) => m.tid !== tid) },
        ] };
      }

      /** @param {string} v */
      function paint(v) {
        view = v;
        const { q, list } = groups(v), shown = list.filter((group) => group.rows.length);
        if (!shown.length) {
          redraw(box, q ? `<p class="fr-none">No artifact matches “${esc(q)}”.</p>`
            : `<p class="fr-none">Nothing made here yet. The files, pages and links a thread makes show here.</p>`);
          return;
        }
        redraw(box, `<ul class="ag-list tg-list stg-rows">${shown.map((group) => {
          const folded = !q && !!folds[group.k], n = group.rows.length;
          const head = headHtml(`data-art-fold="${group.k}" aria-expanded="${!folded}"`,
            `<span class="tg-w">${esc(group.word)}</span><span class="fr-n">${n}</span>`);
          if (folded) return head;
          const cap = q || more || group.k === "here" ? n : EARLIER, rows = group.rows.slice(0, cap);
          const rest = n > rows.length ? headHtml(`data-art-more aria-expanded="false"`,
            `<span class="tg-w">Show ${n - rows.length} more</span>`, true) : "";
          return head + rows.map(rowHtml).join("") + rest;
        }).join("")}</ul>`);
      }

      /** @param {Event} event */
      const onClick = (event) => {
        const target = event.target instanceof Element ? event.target : null;
        const group = target?.closest("[data-art-fold]")?.getAttribute("data-art-fold");
        if (group) {
          folds[group] = !folds[group];
          paint(view);
          /** @type {HTMLElement | null} */ (box.querySelector(`[data-art-fold="${group}"]`))?.focus({ preventScroll: true });
        } else if (target?.closest("[data-art-more]")) { more = true; paint(view); }
      };
      const onInput = () => paint(view);
      host.addEventListener("click", onClick);
      field.addEventListener("input", onInput);
      return {
        /** @param {string} v */
        count: (v) => madeOf(projectOf(v)).length,
        paint,
        dispose() { host.removeEventListener("click", onClick); field.removeEventListener("input", onInput); },
      };
    },
  };
}
