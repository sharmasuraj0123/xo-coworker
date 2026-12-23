import type { At, Entry, Kernel, ModuleContext } from "../../core/kernel/types";
import type { EntryInput } from "../../core/ui/a11y/focus.js";
import type { Agent, Change, Group } from "./threads/list-types";

declare module "../../core/kernel/types" {
  interface KeyedPlaceEntries {
    "panel.frame:map": MapFrame;
    "panel.frame:changes": ChangesFrame;
    "panel.frame:automations": ListFrame;
    "panel.frame:personas": ListFrame;
    "panel.frame:artifacts": ListFrame;
  }
  interface PlaceEntries {
    "panel.tab": PanelTab;
    "panel.frame": MapFrame | ChangesFrame | ListFrame;
    "panel.page": PageSpec;
  }
  interface Services { mapControls: MapApi; stage: Stage }
}

export type Stage = ReturnType<typeof import("./stage.js").createStage>;
export type StageNavigation = Pick<Stage, "leave" | "close" | "isOpen">;
export type StagePlaces = Pick<Kernel["places"], "get" | "entries" | "watch" | "has" | "contribute">;

/** A tab the panel offers: one of its own, or a tool its + menu opens. */
export interface PanelTab extends Entry {
  label: string;
  icon: string;
  order: number;
  /** Listed under +, and closed with its ×. */
  tool?: boolean;
  /** The panel.page it shows; without one, it shows the panel.frame of its id. */
  page?: string;
  /** What + does in place of showing its page (Sub-agents opens the main thread's). */
  open?(): void;
}

/** A tab as the bar draws it. */
export interface TabView { id: string; label: string; icon: string; tool: boolean; needs?: boolean }

export interface Page { name: string; key: string }

export interface PageSpec {
  /** The tab it opens inside, under a ← back; without one, it is a tab of its own. */
  in?: string;
  icon?: string;
  title?: string | ((key: string) => string);
  backTo?: (key: string) => string;
  lead?: (key: string) => string;
  act?: (name: string, el: Element) => void;
  mount?: (host: HTMLElement, at: At & { key: string }) => void | (() => void);
  onShow?: (key: string, opts: { focus: boolean }) => void;
  focusEntry?: (heading: HTMLElement | null, input: EntryInput) => void;
  onHide?: (key: string) => void;
  close?: (key: string) => void;
  canClose?: (key: string) => boolean | Promise<boolean>;
  up?: (key: string) => boolean;
  escape?: (key: string) => boolean;
}

export interface MapApi {
  mode: "graph" | "tree";
  setMode(mode: "graph" | "tree"): void;
  show(view: string): void;
  hide(): void;
}
export interface MapFrame extends Entry { title: string; mount(host: HTMLElement): void | (() => void) }

/** A tab's body that draws itself from the view (Automations, Agents, Artifacts). */
export interface TabPanel {
  /** What one row is, for the tab's "3 automations" and its "New automation"; a tab without one draws its own head. */
  noun?: string;
  paint(view: string): void;
  dispose(): void;
  count?(view: string): number;
  create?(view: string): void;
}
export interface ListFrame extends Entry { title: string; mount(host: HTMLElement): TabPanel }

export interface ChangesFrameOptions {
  view(): string;
  openFile(scope: { project: string; worktree?: string | null }, path: string, from?: Element | null): void;
  onChange(): void;
}
export interface ChangesHead { count: number; total: { add: number; del: number }; follow: boolean }
export interface ChangesPanel {
  dispose?(): void;
  head(): ChangesHead | null;
  paint(): void;
  toggleFollow(): void;
  select(path: string): boolean;
  resume(view: string): void;
  chosen(view: string): string | null;
}
export interface ChangesFrame extends Entry {
  title: string;
  mount(host: HTMLElement, options: ChangesFrameOptions): ChangesPanel;
  theme(theme: string): void;
}

export interface StageState {
  open: boolean;
  full: boolean;
  returnTo: HTMLElement | null;
  resume?: boolean;
  /** The tab shown. */
  tab: string;
  /** The tools open as tabs, in the order they opened. */
  tools: string[];
  /** The panel's own tabs that were closed; + brings each back to its place. */
  closed: string[];
  /** A page open inside a tab, by the tab's id. */
  drill: Record<string, Page>;
  /** The key each page tab last showed. */
  keys: Record<string, string>;
}

interface StageFile { path: string; name?: string; project?: string; rel: string; show?: "changes" }

export interface StageDeps {
  mapControls?(): MapApi | undefined;
  files: { changes(view: string): Change[] };
  place?(view: string): boolean;
  viewer: { open(file: StageFile, from?: Element | null): void };
  view(): string;
  go(view: string, event: Event | undefined, show: import("./threads/thread-navigation-types").ShowPage): void;
  announce(message: string): void;
  onChange?(): void;
  frames?(): string[];
  agents?: (view: string) => Agent[];
  threads?: ((view: string) => Group[]) | null;
  chats?: { is(view: string): boolean; groups(view: string, filter?: string): Group[] | null; note(): string } | null;
  shell?: ((on: boolean, host?: HTMLElement, view?: string) => void) | null;
  owns?(event: Event): boolean;
  at(): At;
  places: StagePlaces;
  /** Whether the world has loaded: until then an open panel shows a spinner. */
  ready?(): boolean;
}

/** The panel's keys. */
export interface StageKeysDeps {
  el: HTMLElement;
  scope: Pick<ModuleContext, "listen">;
  /** A key pressed in the Shell's terminal: every key there is the shell's. */
  owns(event: Event): boolean;
  /** / in the panel: to the Threads filter, when it shows. */
  find(): boolean;
  /** Esc's steps, first to last: the + menu, the page's own, back out of a page opened in a tab, out of full size, closed. */
  steps: (() => boolean)[];
}

/** The parts the panel is made of, for the API the rest of the app calls. */
export interface StageParts {
  S: StageState;
  el: HTMLElement;
  slot: HTMLElement;
  scope: ReturnType<typeof import("../../core/kernel/scope.js").createScope>;
  view(): string;
  place(view: string): boolean;
  frames(): string[];
  router: ReturnType<typeof import("./tabs/router.js").createRouter>;
  model: ReturnType<typeof import("./tabs/model.js").createTabModel>;
  presence: ReturnType<typeof import("./layout/presence.js").createPresence>;
  pages: ReturnType<typeof import("./pages/pages.js").createPages>;
  bar: ReturnType<typeof import("./bar/bar.js").createBar>;
  bodies: ReturnType<typeof import("./tabs/bodies.js").createBodies>;
  binding: ReturnType<typeof import("./tabs/frames.js").bindFrames>;
  back(): void;
  paint(): void;
  sync(): void;
  openFromPanel(destination: string, event?: Event): void;
  names(fn: (view: string) => string): void;
}
