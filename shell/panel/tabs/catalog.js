// @ts-check

// Which tabs this place offers, and what each one is: a body of the panel's, a frame's, or a page.

/** @import { PanelTab } from "../types.d.ts" */

/** @import { CatalogDeps } from "./types.d.ts" */

/** The tabs the app's shape can turn off. */
const SHAPED = new Set(["changes", "map"]);

/** @param {CatalogDeps} deps */
export function createCatalog({ places, at, chats, frames, framed, pages }) {
  /** @param {string} id */
  const entry = (id) => places.get("panel.tab", id);

  /** @param {PanelTab} tab */
  function usable(tab) {
    if (tab.page) return !!pages.spec(tab.page);
    if (SHAPED.has(tab.id) && !frames().includes(tab.id)) return false;
    return tab.id === "threads" || framed(tab.id);
  }

  /** The tabs here, in order; on a chat, only its Chats. @returns {PanelTab[]} */
  function offered() {
    const here = places.entries("panel.tab", at()).filter(usable);
    return chats() ? here.filter((tab) => tab.id === "threads") : here;
  }

  return {
    offered,
    /** @param {string} id */
    known: (id) => !!entry(id),
    /** @param {string} id */
    tool: (id) => !!entry(id)?.tool,
    /** The page a tab is, if it is one: its own, or an app's page opened as a tab. @param {string} id @returns {string | null} */
    page: (id) => entry(id)?.page ?? (!entry(id) && pages.spec(id) ? id : null),
    /** The tab a page is. @param {string} name */
    of: (name) => offered().find((tab) => tab.page === name)?.id ?? null,
    /** A tab that opens its page its own way (the main thread's Sub-agents, a shell for here). @param {string} id */
    open(id) {
      const hook = entry(id)?.open;
      if (!hook) return false;
      hook();
      return true;
    },
    /** An app's page as a tab: its title and icon. @param {string} id */
    looks(id) {
      const spec = chats() ? undefined : pages.spec(id);
      return spec ? { label: pages.title({ name: id, key: id }), icon: spec.icon ?? "app-badge" } : null;
    },
  };
}
