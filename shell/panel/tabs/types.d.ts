import type { At, ModuleContext } from "../../../core/kernel/types";
import type { EntryInput } from "../../../core/ui/a11y/focus.js";
import type { SurfaceScope } from "../../surface-types";
import type {
  ChangesFrameOptions, ChangesPanel, MapApi, Page, PageSpec, PanelTab, StageDeps, StagePlaces, StageState, TabPanel,
} from "../types";
import type { createTabModel } from "./model.js";
import type { createPages } from "../pages/pages.js";

export type TabScope = Pick<ModuleContext, "listen">;
export type Model = ReturnType<typeof createTabModel>;
export type Pages = ReturnType<typeof createPages>;

/** A tab's name and icon. */
export interface Looks { label: string; icon: string }

export interface TabModelDeps {
  S: StageState;
  offered(): PanelTab[];
  known(id: string): boolean;
  /** An app's page opened as a tab: how it looks, or null when it can't be one here. */
  page(id: string): Looks | null;
  persist(): void;
}

export interface CatalogDeps {
  places: StagePlaces;
  at(): At;
  chats(): boolean;
  frames(): string[];
  framed(id: string): boolean;
  pages: { spec(name: string): PageSpec | undefined; title(page: Page): string };
}

/** How the screen catches up: focus the page, from where it opened, show it again, slide it in or out. */
export interface Settle { focus?: boolean; input?: EntryInput; from?: At; force?: boolean; motion?: "in" | "out" | null }

/** What the router asks about a tab. */
export interface TabLookup {
  body(id: string): HTMLElement | null;
  page(id: string): string | null;
  of(page: string): string | null;
  known(id: string): boolean;
  tool(id: string): boolean;
  open(id: string): boolean;
}

export interface RouterDeps {
  S: StageState;
  model: Model;
  pages: Pages;
  host: HTMLElement;
  scope: { signal: AbortSignal };
  tabs: TabLookup;
  placeless(): boolean;
  reveal(): void;
  close(): void;
  changed(tab: string, page: Page | null): void;
  /** Focus was in what went out of sight: it goes to the tab that shows now. */
  refocus(tab: string): void;
}

/** The mounted frames a tab's body draws from. */
export interface Frames { changes: ChangesPanel | undefined; list(id: string): TabPanel | undefined }

export interface BodiesDeps {
  views: HTMLElement;
  scope: TabScope;
  deps: StageDeps;
  folds(): Record<string, boolean>;
  fold(group: string): void;
  map(): MapApi | undefined;
}

export interface FramesDeps {
  places: StagePlaces;
  scope: SurfaceScope;
  mapControls: StageDeps["mapControls"];
  host(id: string): HTMLElement;
  options: ChangesFrameOptions;
  fallback(): HTMLElement;
  refresh(): void;
}

export interface MapTabDeps { box: HTMLElement; scope: TabScope; map(): MapApi | undefined }

export interface ListTabDeps { box: HTMLElement; scope: TabScope }

export interface ChangesTabDeps { box: HTMLElement; files: StageDeps["files"] }
