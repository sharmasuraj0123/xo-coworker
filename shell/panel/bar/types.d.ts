import type { ModuleContext } from "../../../core/kernel/types";
import type { TabView } from "../types";

export type BarScope = Pick<ModuleContext, "listen" | "effect" | "frame" | "signal">;

/** What the bar draws: the tabs, the one selected, the tools under +, which of them are open, and full size. */
export interface BarState {
  tabs: TabView[];
  selected: string;
  tools: TabView[];
  open(id: string): boolean;
  full: boolean;
}

/** What the bar's controls do. */
export interface BarActions {
  select(id: string, focus: boolean): void;
  close(id: string): void;
  tool(id: string): void;
}

export interface BarDeps { el: HTMLElement; scope: BarScope; actions: BarActions }

export interface MenuDeps {
  button: HTMLElement;
  list: HTMLElement;
  scope: Pick<ModuleContext, "listen" | "effect">;
  pick(id: string): void;
}
