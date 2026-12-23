// @ts-check

import type { Group, Made } from "./types.d.ts";
import type { createMadeStore } from "./store.js";
import type { createPreviews } from "./previews.js";
import type { createCards } from "./cards.js";

type Line = ReturnType<typeof import("../../core/ui/virtual.js").galleryLines<Group>>["lines"][number];

export interface GalleryState {
  kind: string;
  pid: string;
  q: string;
  els: Map<string, HTMLElement>;
  byKey: Map<string, Made>;
  lines?: Line[] | null;
  box?: HTMLElement | null;
  built?: boolean;
  M?: { cols: number; gap: number; headH: number; cardH: number };
  placeQueued?: boolean;
  arrive?: boolean;
  tio?: IntersectionObserver;
  filter?: string;
  placeholder?: string;
}

export interface GalleryDeps {
  scope?: import("../../core/kernel/types").Lifetime;
  MS: ReturnType<typeof createMadeStore>;
  PV: ReturnType<typeof createPreviews>;
  syncCards: ReturnType<typeof createCards>["syncCards"];
  PROJ: (id: string) => string;
  sk: { tile: (where: boolean | "page", i?: number) => string; bar: (width?: string, cls?: string) => string };
}

export interface MadeDeps {
  scope: import("../../core/kernel/types").Lifetime;
  world: import("./read-types.d.ts").MadeWorld & {
    thread: (id: string | null) => Parameters<typeof import("../../core/services/world/relay.js").sharedFileRoute>[0];
  };
  go: (view: string) => void;
  VW: { open: (file: MadeFile, from: Element | null) => void };
  PROJ: (id: string) => string;
  schedule: () => void;
  announce: (words: string) => void;
  notify?: import("./read-types.d.ts").MadeStoreOptions["notify"];
  canUndo?: import("./read-types.d.ts").MadeStoreOptions["canUndo"];
  skTile: GalleryDeps["sk"]["tile"];
  skBar: GalleryDeps["sk"]["bar"];
  rememberedMade: () => number | null | undefined;
}

interface MadeFile {
  path: string;
  name: string;
  type: string;
  bytes: number | null;
  project?: string;
  rel?: string;
  why?: string;
}

declare module "../../core/kernel/types" {
  interface Services {
    homeSkeleton: Pick<MadeDeps, "skTile" | "skBar" | "rememberedMade">;
    artifactCatalog: Pick<ReturnType<typeof import("./made.js").createMade>, "latestOf">;
  }
}
