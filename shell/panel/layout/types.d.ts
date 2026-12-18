import type { ModuleContext } from "../../../core/kernel/types";
import type { createScope } from "../../../core/kernel/scope.js";

export type LayoutScope = ReturnType<typeof createScope>;

export interface LayoutState { full: boolean; open: boolean }

export interface WidthOptions { el: HTMLElement; S: LayoutState; coverSync(): void }

export interface Presence extends LayoutState { returnTo: HTMLElement | null }

export interface PresenceDeps {
  el: HTMLElement;
  S: Presence;
  scope: Pick<ModuleContext, "frame">;
  cover(): void;
  persist(): void;
  announce(message: string): void;
  /** The panel is open: its width, tabs and body follow; settle is false when what opened it shows its page itself. */
  shown(how: { settle: boolean }): void;
  /** It is about to close: its pages go. */
  closing(): void;
  changed(): void;
}
