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
