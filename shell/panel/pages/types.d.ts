import type { At, ModuleContext } from "../../../core/kernel/types";
import type { Page, PageSpec, StagePlaces } from "../types";

export interface PagesDeps {
  host: HTMLElement;
  scope: Pick<ModuleContext, "effect" | "signal">;
  places: StagePlaces;
  at(): At;
  /** A page went from the place: whatever showed it lets it go. */
  gone(name: string): void;
}

/** A page's row: the page, its spec and title, and the tab it opened inside, when it did. */
export interface PageBarShown { page: Page; spec: PageSpec | undefined; title: string; inside: string | null }
