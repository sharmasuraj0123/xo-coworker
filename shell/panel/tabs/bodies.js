// @ts-check

// The tabs' bodies: Threads, Changes and Map are the panel's own; a module's list tab mounts into a body of its id.

import { createThreadsTab } from "../threads/threads-tab.js";
import { createChangesTab } from "./changes-tab.js";
import { createMapTab } from "./map-tab.js";
import { createListTab } from "./list-tab.js";

/** @import { BodiesDeps, Frames } from "./types.d.ts" */

/** @param {BodiesDeps} options */
export function createBodies({ views, scope, deps, folds, fold, map }) {
  /** @type {Map<string, HTMLElement>} */
  const bodies = new Map();
  /** @param {string} id */
  function body(id) {
    let found = bodies.get(id);
    if (!found) {
      found = document.createElement("div");
      found.className = "stg-v";
      found.dataset.v = id;
      found.hidden = true;
      views.append(found);
      bodies.set(id, found);
    }
    return found;
  }
  const threads = createThreadsTab({ host: body("threads"), scope, lists: deps, folds, fold });
  const changes = createChangesTab({ box: body("changes"), files: deps.files });
  const mapTab = createMapTab({ box: body("map"), scope, map });
  /** @type {Map<string, ReturnType<typeof createListTab>>} */
  const lists = new Map();
  /** @param {string} id */
  function list(id) {
    let found = lists.get(id);
    if (!found) lists.set(id, found = createListTab({ box: body(id), scope }));
    return found;
  }

  return {
    threads, changes, map: mapTab,
    /** Where a frame mounts. @param {string} id */
    host: (id) => id === "changes" ? changes.host : id === "map" ? mapTab.host : list(id).host,
    /** The body a tab shows, once it has one. @param {string} id */
    of: (id) => bodies.get(id) ?? null,
    /** The tab that shows draws itself. @param {string} tab @param {string} v @param {Frames} frames */
    paint(tab, v, frames) {
      if (tab === "threads") threads.paint(v);
      else if (tab === "changes") changes.paint(v, frames.changes);
      else if (tab === "map") mapTab.paint();
      else lists.get(tab)?.paint(v, frames.list(tab));
    },
  };
}
