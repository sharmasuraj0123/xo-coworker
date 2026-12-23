export type Hold = NonNullable<Parameters<typeof import("../../core/services/world/held.js").heldWords>[0]>;

interface SideThread {
  project: string;
  state: string;
  host?: boolean;
  held?: Hold | null;
  busy?: boolean;
}

export interface SideNeed {
  admitted?: boolean;
  later?: boolean;
  group: string;
  risk?: string;
  t: Pick<SideThread, "project" | "host">;
}

export interface SideRowsDeps<N extends SideNeed> {
  view: () => string;
  world: {
    state: { loaded: boolean; threads: SideThread[] };
    act: { coordinatorBusy: (project: string) => unknown; coordinatorHeld?: (project: string) => Hold | null };
  };
  D: { needItems: () => N[] };
  projects: () => { id: string; name: string }[];
  convThread: (view: string) => { project: string } | null | undefined;
  isBusy: (thread: SideThread) => boolean;
  isHeld: (thread: SideThread) => boolean;
  askShort: (need: N) => string;
  projectIcon: (project: string) => string;
  projectTint: (project: string) => number;
  folded: () => boolean;
  /** What a page counts as needing you (the Inbox's own rows), beside the decisions. */
  pageCount: (page: string) => number;
}

declare module "../../core/kernel/types" {
  interface Services {
    rail: { side: import("./side-types").Side; rows(needs: import("../render-types").FrameNeeds): void };
  }
}
