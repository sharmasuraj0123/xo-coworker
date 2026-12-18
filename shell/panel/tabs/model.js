// @ts-check

/** @import { PanelTab, TabView } from "../types.d.ts" */

/** @import { TabModelDeps } from "./types.d.ts" */

/** Which tabs the panel offers here, which tools are open as tabs, and which tab shows. @param {TabModelDeps} deps */
export function createTabModel({ S, offered, known, page, persist }) {
  /** @param {PanelTab} tab @returns {TabView} */
  const view = (tab) => ({ id: tab.id, label: tab.label, icon: tab.icon, tool: !!tab.tool });

  /** The bar: the panel's own tabs, then the tools opened, in the order they opened. @returns {TabView[]} */
  function bar() {
    const here = offered();
    const tabs = here.filter((tab) => !tab.tool).map(view);
    for (const id of S.tools) {
      const tab = here.find((candidate) => candidate.id === id);
      if (tab?.tool) tabs.push(view(tab));
      const looks = !tab && !known(id) ? page(id) : null;
      if (looks) tabs.push({ id, ...looks, tool: true });
    }
    return tabs;
  }

  /** The + menu: every tool offered here. */
  const menu = () => offered().filter((tab) => tab.tool).map(view);

  /** The tab that shows: the one chosen, or the first when that one isn't offered here. */
  function current() {
    const tabs = bar();
    return tabs.find((tab) => tab.id === S.tab)?.id ?? tabs[0]?.id ?? "";
  }

  /** @param {string} id */
  function select(id) {
    if (S.tab === id) return false;
    S.tab = id;
    persist();
    return true;
  }

  /** A tool becomes a tab, last in the bar, and shows. @param {string} id */
  function open(id) {
    if (!S.tools.includes(id)) S.tools = [...S.tools, id];
    S.tab = id;
    persist();
  }

  /** A tool's tab goes; the tab before it shows if it was showing. @param {string} id @returns {string | null} the tab that shows now */
  function close(id) {
    const tabs = bar(), at = tabs.findIndex((tab) => tab.id === id);
    if (!S.tools.includes(id)) return null;
    S.tools = S.tools.filter((tool) => tool !== id);
    if (S.tab === id) S.tab = (tabs[at - 1] ?? tabs[at + 1])?.id ?? "";
    persist();
    return S.tab;
  }

  return { bar, menu, current, select, open, close, isOpen: (/** @type {string} */ id) => S.tools.includes(id) };
}
