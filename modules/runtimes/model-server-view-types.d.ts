import type { CheckedServer, FoundServer, ModelStatus, SavedServer, TriedModel } from "../../core/platform/model-server-types";

export interface ViewState {
  /** the runtime's name as people say it ("OpenCode") */
  runtimeName: string;
  saved: SavedServer[] | null;
  found: FoundServer[];
  statuses: Map<string, ModelStatus>;
  checked: CheckedServer | null;
  tried: TriedModel | null;
  selected: string;
  listError: string;
  statusError: string;
  actionError: string;
  errorRow: string;
  busy: string;
  busyRow: string;
  reading: boolean;
  /** the saved server whose Remove is asking to be confirmed */
  confirming: string;
}

/** What the model servers page needs; runtime is the one whose row opened it. */
export interface ModelServersDeps {
  host: Element;
  runtime: string;
  back: () => void;
  announce: (words: string) => void;
  changed: () => void;
  signal: AbortSignal;
}
