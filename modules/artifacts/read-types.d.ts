import type { MadeRow, MadeThread } from "./types";

export type MadeReader = (
  chat: string,
  query: { limit: number; before?: string },
  options: { signal: AbortSignal }
) => Promise<{ made?: MadeRow[]; next_before?: string | null } | null>;

export interface MadeReadState {
  at: number;
  rows: MadeRow[] | null;
  more: string | null;
  end: boolean;
  off: boolean;
  olderFailed: boolean;
  pages: number;
  version: number;
  key: symbol;
  pendingPins: Map<string, boolean>;
  readingPins: Map<string, boolean> | null;
  hidden: Set<string>;
}

interface MadeProject {
  id: string;
  chatId?: string | null;
  name?: string;
}

export interface MadeWorld {
  state: { threads: MadeThread[]; projects: MadeProject[] };
  project(id: string): MadeProject | null | undefined;
}

export interface MadeStoreOptions {
  world: MadeWorld;
  api: {
    made: MadeReader;
    pinMade(chat: string, id: string, on: boolean): Promise<unknown>;
    removeMade(chat: string, id: string): Promise<unknown>;
  };
  scope: import("../../core/kernel/types").Lifetime;
  schedule(): void;
  announce(words: string): void;
  /** The app's notice line with its Undo; without it a removal is saved at once. */
  notify?: ((notice: Record<string, unknown>, ms: number) => void) | null;
  /** Whether the notice line is on screen now: off it, Undo can't be reached, so it goes at once. */
  canUndo?: () => boolean;
  undoMs?: number;
}

export type CreateMadePins = (
  write: MadeStoreOptions["api"]["pinMade"],
  setPin: (chat: string, id: string, pinned: boolean, pending: boolean) => void,
  signal: AbortSignal,
  failed: (message: string) => void,
) => (chat: string, id: string, current: boolean) => void;
