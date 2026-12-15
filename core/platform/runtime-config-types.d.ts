/** The folders a Space keeps projects and its own data in, as host paths. */
export interface Roots {
  xo_projects_root: string;
  quirq_state_root: string;
}

/** Saved folders are read when the server starts: until then `applied` is what it uses. */
export interface RootSettings {
  applied: Roots;
  configured: Roots;
  change_required: boolean;
  /** What to run on the host when a plain restart can't move the folders (an installer-managed container). */
  apply_command: string;
}

/** Saved runtime settings; the server uses them from its next start. */
export interface RuntimeSettings {
  agent_name: string;
  watcher_enabled: boolean;
  watcher_interval_seconds: number;
  watcher_source_mode: "active" | "all";
}

export interface PathStatus {
  container_path: string;
  host_path: string;
  exists: boolean;
}

/** One runtime's session folder, as activity collection sees it. */
export interface RuntimeSource {
  name: string;
  active: boolean;
  /** Read by activity collection under the settings in use. */
  watched: boolean;
  /** Whether its command is installed; null when the runtime has none to look for. */
  binary_available?: boolean | null;
  home: PathStatus;
  /** Session files found, up to the server's scan limit. */
  session_files: number;
}

export interface RuntimeConfig {
  configured: RuntimeSettings;
  applied: RuntimeSettings;
  restart_required: boolean;
  restart_reasons: string[];
  restart_mode: string;
  managed_container: boolean;
  roots: RootSettings;
  agents: RuntimeSource[];
}

export interface RuntimeConfigSaved {
  ok: true;
  status: RuntimeConfig;
}
