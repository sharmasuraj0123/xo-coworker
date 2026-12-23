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
  /** The app's notice line with its Undo. */
  notify?: ((notice: Record<string, unknown>, ms: number) => void) | null;
  /** Whether the notice line is on screen now: off it, the item keeps its place with its own Undo. */
  canUndo?: () => boolean;
  /** A card whose Undo ran out is about to leave (its focus can move first). */
  leaving?: (key: string) => void;
  /** How long a removal can be undone; 0 saves it at once. */
  undoMs?: number;
}

export type CreateMadePins = (
  write: MadeStoreOptions["api"]["pinMade"],
  setPin: (chat: string, id: string, pinned: boolean, pending: boolean) => void,
  signal: AbortSignal,
  failed: (message: string) => void,
) => (chat: string, id: string, current: boolean) => void;
