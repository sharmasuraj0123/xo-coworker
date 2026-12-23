// @ts-check

// The panel.frame entries, each mounted once into its tab's body: Changes, Map, and the lists (Automations, Agents, Artifacts).

import { ownSurface } from "../../surfaces.js";

/** @import { ChangesPanel, ListFrame, MapFrame, ChangesFrame, TabPanel } from "../types.d.ts" */

/** @import { FramesDeps } from "./types.d.ts" */

/** @typedef {{ entry: MapFrame | ChangesFrame | ListFrame, changes?: ChangesPanel, list?: TabPanel, retire: () => void }} Mounted */

/** @param {FramesDeps} deps */
export function bindFrames({ places, scope, mapControls, host, options, fallback, refresh }) {
  /** @type {Map<string, Mounted>} */
  const mounted = new Map();

  const changesFrame = () => /** @type {ChangesFrame | undefined} */ (mounted.get("changes")?.entry);

  /** @param {MapFrame | ChangesFrame | ListFrame} entry */
  function mount(entry) {
    const id = entry.id, target = host(id);
    /** @type {Mounted} */
    const held = { entry, retire: () => {} };
    /** @type {() => void} */
    let undo;
    if (id === "changes") {
      const panel = /** @type {ChangesFrame} */ (entry).mount(target, options);
      held.changes = panel;
      undo = () => panel.dispose?.();
    } else if (id === "map") {
      const dispose = /** @type {MapFrame} */ (entry).mount(target);
      undo = () => dispose?.();
    } else {
      const panel = /** @type {ListFrame} */ (entry).mount(target);
      held.list = panel;
      undo = () => panel.dispose();
    }
    mounted.set(id, held);
    held.retire = ownSurface(scope, target, () => { if (mounted.get(id) === held) mounted.delete(id); undo(); }, fallback);
  }

  function sync() {
    const live = new Map(places.entries("panel.frame").map((entry) => [entry.id, entry]));
    for (const [id, held] of [...mounted]) if (live.get(id) !== held.entry) held.retire();
    for (const entry of live.values()) if (!mounted.has(entry.id)) mount(entry);
  }

  scope.effect(() => places.watch("panel.frame", () => { sync(); refresh(); }));
  sync();
  return {
    /** Is the tab's frame here? @param {string} id */
    has: (id) => mounted.has(id),
    get map() { return mounted.has("map") ? mapControls?.() : undefined; },
    get changes() { return mounted.get("changes")?.changes; },
    /** @param {string} id */
    list: (id) => mounted.get(id)?.list,
    /** @param {string} theme */
    theme(theme) { changesFrame()?.theme(theme); },
  };
}
