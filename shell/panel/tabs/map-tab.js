// @ts-check

// The Map tab: Diagram | Graph over the map, which draws only while its tab shows.

import { ICON } from "../../../core/ui/icons/names.js";
import { part } from "../dom.js";

/** @import { MapTabDeps } from "./types.d.ts" */

/** One of the map's two views. @param {string} id @param {string} icon @param {string} words */
const modeButton = (id, icon, words) => `<button type="button" role="tab" class="stg-sg" id="stage-map-${id}" aria-controls="stage-map" ` +
  `data-map-mode="${id}">${icon}<span>${words}</span></button>`;

/** @param {MapTabDeps} deps */
export function createMapTab({ box, scope, map }) {
  box.innerHTML = `<div class="stg-ctl"><div class="stg-seg" role="tablist" aria-label="Map view">` +
    modeButton("tree", ICON.map, "Diagram") + modeButton("graph", ICON.graph, "Graph") +
    `</div></div><div class="stg-map" id="stage-map" role="tabpanel"></div>`;
  const host = part(box, ".stg-map");
  const modes = [...box.querySelectorAll("[data-map-mode]")].filter((node) => node instanceof HTMLElement);
  let drawing = /** @type {string | null} */ (null);

  function paint() {
    const now = map()?.mode;
    for (const button of modes) {
      const on = now === button.dataset.mapMode;
      button.classList.toggle("is-on", on);
      button.setAttribute("aria-selected", String(on));
      button.tabIndex = on ? 0 : -1;
    }
    if (now) host.setAttribute("aria-labelledby", `stage-map-${now}`);
  }

  /** @param {string | undefined} mode */
  function pick(mode) {
    const api = map();
    if (!api || (mode !== "tree" && mode !== "graph")) return;
    api.setMode(mode);
    paint();
  }

  scope.listen(box, "click", (event) => {
    const target = event.target instanceof Element ? event.target.closest("[data-map-mode]") : null;
    if (target instanceof HTMLElement) pick(target.dataset.mapMode);
  });
  scope.listen(box, "keydown", (event) => {
    const e = /** @type {KeyboardEvent} */ (event);
    const at = modes.findIndex((button) => button === e.target);
    const step = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: modes.length - 1 }[e.key];
    if (at < 0 || step === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    const next = modes[(step + modes.length) % modes.length];
    next.focus();
    pick(next.dataset.mapMode);
  });

  return {
    host, paint,
    /** The map draws while its tab shows, and stops when it hides. @param {string | null} v */
    shown(v) {
      if (v === drawing) return;
      drawing = v;
      if (v) map()?.show(v); else map()?.hide();
    },
  };
}
