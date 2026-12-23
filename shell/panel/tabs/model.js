// @ts-check

/** @import { PanelTab, TabView } from "../types.d.ts" */

/** @import { TabModelDeps } from "./types.d.ts" */

/** Which tabs the panel offers here, which are open, and which tab shows. @param {TabModelDeps} deps */
export function createTabModel({ S, offered, known, page, persist }) {
  /** @param {PanelTab} tab @returns {TabView} */
  const view = (tab) => ({ id: tab.id, label: tab.label, icon: tab.icon, tool: !!tab.tool });

  /** One of the panel's own tabs here (Threads, Changes, Artifacts, Files), open or closed. @param {string} id */
  const own = (id) => offered().some((tab) => tab.id === id && !tab.tool);

  /** @param {string} id */
  const unclose = (id) => {
    if (!S.closed.includes(id)) return false;
    S.closed = S.closed.filter((one) => one !== id);
    return true;
  };

  /** The bar: the panel's own tabs not closed, then the tools opened, in the order they opened. @returns {TabView[]} */
  function bar() {
    const here = offered(), mine = here.filter((tab) => !tab.tool);
    const tabs = mine.filter((tab) => !S.closed.includes(tab.id)).map(view);
    for (const id of S.tools) {
      const tab = here.find((candidate) => candidate.id === id);
      if (tab?.tool) tabs.push(view(tab));
      const looks = !tab && !known(id) ? page(id) : null;
      if (looks) tabs.push({ id, ...looks, tool: true });
    }
    // where every tab this place has was closed, the first of the panel's own shows, so the panel is never empty
    if (!tabs.length && mine[0]) tabs.push(view(mine[0]));
    return tabs;
  }

  /** The + menu: the panel's own tabs that were closed, in their places, and every tool offered here. */
  function menu() {
    const shown = new Set(bar().map((tab) => tab.id));
    return offered().filter((tab) => tab.tool || !shown.has(tab.id)).map(view);
  }

  /** The tab that shows: the one chosen, or the first when that one isn't offered here. */
  function current() {
    const tabs = bar();
    return tabs.find((tab) => tab.id === S.tab)?.id ?? tabs[0]?.id ?? "";
  }

  /** A tab shows; one of the panel's own that was closed comes back to its place first. @param {string} id */
  function select(id) {
    const back = unclose(id);
    if (S.tab === id && !back) return false;
    S.tab = id;
    persist();
    return true;
  }

  /** A tool becomes a tab, last in the bar, and shows; a closed tab of the panel's own comes back to its place. @param {string} id */
  function open(id) {
    if (!unclose(id) && !own(id) && !S.tools.includes(id)) S.tools = [...S.tools, id];
    S.tab = id;
    persist();
  }

  /** A tab goes; the tab before it shows if it was showing. @param {string} id @returns {string | null} the tab that shows now */
  function close(id) {
    const tabs = bar(), at = tabs.findIndex((tab) => tab.id === id);
    if (S.tools.includes(id)) S.tools = S.tools.filter((tool) => tool !== id);
    else if (at >= 0 && !S.closed.includes(id)) S.closed = [...S.closed, id];
    else return null;
    if (S.tab === id) S.tab = (tabs[at - 1] ?? tabs[at + 1])?.id ?? "";
    persist();
    return S.tab;
  }

  return {
    bar, menu, current, select, open, close,
    /** A tool open as a tab. @param {string} id */
    isOpen: (id) => S.tools.includes(id),
    /** A tab the bar has now, or a tool open as one. @param {string} id */
    has: (id) => S.tools.includes(id) || bar().some((tab) => tab.id === id),
  };
}
