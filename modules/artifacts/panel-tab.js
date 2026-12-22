// @ts-check

// The panel's Artifacts tab: this thread's things as cards, the rest by thread, kind chips over both, one open in the panel.

import { esc } from "../../core/platform/index.js";
import { COPY_REFUSED, copyText } from "../../core/platform/clipboard.js";
import { ICON } from "../../core/ui/icons/names.js";
import { redraw } from "../../core/ui/redraw.js";
import { startUndoRings } from "../../core/ui/undo-ring.js";
import { chipsHtml, groupHtml, openHtml } from "./panel-html.js";
import { CHIPS, tabGroups, whereOf } from "./panel-view.js";

/** @import { ArtifactsTabDeps, Made } from "./types.d.ts" */

/** A group's "Show N more" and a set's "+N", kept open until the view or the chip changes. @returns {Set<string>} */
const keySet = () => new Set();

/** @param {ArtifactsTabDeps} deps */
export function createArtifactsTab({ madeOf, projectOf, threadOf, previews: PV, announce }) {
  return {
    id: "artifacts", title: "Artifacts",
    /** @param {HTMLElement} host */
    mount(host) {
      host.innerHTML = `<div class="tg-q pa-q"><label class="tg-qf">${ICON.search}<input type="search" data-art-q ` +
        `placeholder="Search artifacts" aria-label="Search artifacts by name, path or thread" autocomplete="off" spellcheck="false">` +
        `</label><div class="pa-chips" role="radiogroup" aria-label="Kind"></div></div><div class="tg-box"></div>`;
      const part = (/** @type {string} */ sel) => /** @type {HTMLElement} */ (host.querySelector(sel));
      const bar = part(".pa-q"), chips = part(".pa-chips"), box = part(".tg-box");
      const field = /** @type {HTMLInputElement} */ (part("[data-art-q]"));
      let view = "", chip = "all";
      let openKey = /** @type {string | null} */ (null);
      const more = keySet(), sets = keySet();
      const folds = /** @type {Record<string, boolean>} */ ({});

      /** @param {string} v */
      const all = (v) => madeOf(projectOf(v));
      /** @param {string} v @param {Made} m */
      const siblingsOf = (v, m) => all(v).filter((x) => x.tid === m.tid);

      /** Read the previews of what's drawn, no more: a project can hold hundreds of pictures. @param {Made[]} items */
      function load(items) {
        const byKey = new Map(items.map((m) => [m.key, m]));
        /** @param {string} sel */
        const drawn = (sel) => [...box.querySelectorAll(sel)].map((el) => byKey.get(el.getAttribute("data-art-open") || ""))
          .filter((m) => !!m);
        PV.loadThumbs(drawn("[data-art-open]").filter((m) => m.kind === "image"));
        PV.loadTexts(drawn(".pa-cb[data-art-open]"));
      }

      /** @param {string} v */
      function paint(v) {
        if (v !== view) { view = v; openKey = null; more.clear(); sets.clear(); }
        const items = all(v), now = Date.now();
        const m = openKey ? items.find((x) => x.key === openKey) : null;
        if (!m) openKey = null;
        bar.hidden = !!m;
        if (m) {
          const siblings = siblingsOf(v, m);
          redraw(box, openHtml(PV, m, siblings, { moreOpen: !folds["open-more"], all: more.has("open-more"), now }));
          startUndoRings(box);
          PV.loadThumbs(siblings.filter((x) => x.kind === "image"));
          PV.loadTexts([m]);
          return;
        }
        redraw(chips, chipsHtml(chip));
        const q = field.value.trim(), groups = tabGroups(items, { tid: threadOf(v), chip, q, now });
        if (!groups.length) {
          const kind = CHIPS.find(([k]) => k === chip)?.[1].toLowerCase() || "artifacts";
          redraw(box, q ? `<p class="fr-none">No artifact matches “${esc(q)}”.</p>`
            : chip !== "all" ? `<p class="fr-none">No ${esc(kind)} made here yet.</p>`
              : `<p class="fr-none">Nothing made here yet. The files, pages and links a thread makes show here.</p>`);
          return;
        }
        redraw(box, `<div class="pa-list">${groups.map((group) => groupHtml(PV, group,
          { folded: !q && !!folds[group.k], all: !!q || more.has(group.k), open: sets, now })).join("")}</div>`);
        load(items);
      }

      /** @param {string} sel */
      const focus = (sel) => {
        const el = /** @type {HTMLElement | null} */ (host.querySelector(sel));
        el?.focus({ preventScroll: true });
        return !!el;
      };
      /** @param {string | null} key */
      function open(key) {
        const back = openKey;
        openKey = key;
        more.delete("open-more");
        paint(view);
        if (key) {
          const scroller = host.closest(".stg-v");
          if (scroller) scroller.scrollTop = 0;
          focus("[data-art-back]");
        }
        else if (back) focus(`[data-art-open="${CSS.escape(back)}"]`);
      }

      /** @param {Event} event */
      const onClick = (event) => {
        const target = event.target instanceof Element ? event.target : null;
        /** @param {string} attr */
        const hit = (attr) => target?.closest(`[${attr}]`)?.getAttribute(attr) ?? null;
        const opened = hit("data-art-open"), fold = hit("data-art-fold"), step = hit("data-art-step");
        const kind = hit("data-art-chip"), grown = hit("data-art-more"), set = hit("data-art-set"), copy = hit("data-art-copy");
        if (opened) open(opened);
        else if (target?.closest("[data-art-back]")) open(null);
        else if (step && openKey) {
          const m = all(view).find((x) => x.key === openKey), list = m ? siblingsOf(view, m) : [];
          const to = list[list.findIndex((x) => x.key === openKey) + Number(step)];
          if (to) { openKey = to.key; paint(view); if (!focus(`[data-art-step="${step}"]:not([disabled])`)) focus("[data-art-back]"); }
        } else if (kind) {
          chip = kind; more.clear(); sets.clear(); paint(view); focus(`[data-art-chip="${kind}"]`);
        } else if (fold) {
          folds[fold] = !folds[fold]; paint(view); focus(`[data-art-fold="${fold}"]`);
        } else if (grown) { more.add(grown); paint(view); }
        else if (set) { sets.add(set); paint(view); }
        else if (copy) {
          const m = all(view).find((x) => x.key === copy);
          if (m) void copyText(whereOf(m)).then((ok) => announce(ok ? "Copied" : COPY_REFUSED));
        }
      };
      /** @param {KeyboardEvent} event */
      const onKey = (event) => {
        if (event.key !== "Escape" || !openKey) return;
        event.preventDefault(); event.stopPropagation();
        open(null);
      };
      const onInput = () => paint(view);
      host.addEventListener("click", onClick);
      host.addEventListener("keydown", onKey);
      field.addEventListener("input", onInput);
      return {
        /** @param {string} v */
        count: (v) => all(v).length,
        paint,
        dispose() {
          host.removeEventListener("click", onClick); host.removeEventListener("keydown", onKey);
          field.removeEventListener("input", onInput);
        },
      };
    },
  };
}
