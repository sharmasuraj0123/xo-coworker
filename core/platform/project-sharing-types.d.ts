/** One repo the commit relay knows, keyed by `host/owner/name` in the status. */
export interface SharingRepo {
  /** The project folder here that holds it, or null when it isn't cloned here. */
  project: string | null;
  shared: boolean;
  available: boolean;
  /** Active rows at the swarm, this Space's included; null when not reported. */
  members?: number | null;
  last_fetch_at: string | null;
  last_error: string | null;
}

/** A transition the relay saw; it keeps them in memory, so a restart empties the list. */
export interface SharingEvent {
  at: string;
  repo: string;
  kind: "shared_with_you" | "fetched" | "error" | "revoked" | "cloned" | "clone_failed" | string;
  detail: string;
}

/** GET /api/project-sharing/status: a window into the relay's poller. */
export interface SharingStatus {
  enabled: boolean;
  /** disabled | no_workspace_id | no_auth, while parked. */
  reason: string | null;
  cadence: "parked" | "running" | string;
  last_poll_at: string | null;
  last_poll_ok: boolean | null;
  repos: Record<string, SharingRepo>;
  recent: SharingEvent[];
  own_workspace_id: string | null;
  watch_branch: string;
}

export interface SharingCommit {
  hash: string;
  subject: string;
  author: string;
  date: string;
}

/** GET /api/xo-projects/{id}/commits: origin/<branch> (or HEAD) and how far HEAD is behind it. */
export interface ProjectCommits {
  project_id: string;
  branch: string;
  source: string;
  /** null when origin/<branch> isn't known here. */
  behind: number | null;
  commits: SharingCommit[];
  /** The project folder on this machine. */
  path: string;
}

export interface SharingMember {
  workspace_id: string;
  role: string;
  status: string;
  /** false: that Space hasn't checked in yet. */
  bound?: boolean;
}

/** GET /api/xo-projects/{id}/members: the swarm's group for the project's repo. */
export interface ProjectMembers {
  project_id: string;
  repo: string;
  own_workspace_id: string | null;
  members: SharingMember[];
}

export interface SharingReceipt { ok: true; repo: string }

export interface ApplyReceipt { project_id: string; branch: string; applied: number; head: string | null }

export interface CheckReceipt { ok: true }

export interface RemovalBlocker { code: string; message: string }

export interface RemovalPeer { user_id: string; role: string; label: string | null }

/** A linked worktree: XO's (with its thread) or not, and why it blocks when it does. */
export interface RemovalWorktree {
  path: string;
  branch: string | null;
  xo: boolean;
  chat_id?: string | null;
  thread_ts?: string | null;
  reason?: string;
}

/** GET /api/xo-projects/{id}/removal: what stands in the way of removing the project's folder here. */
export interface ProjectRemoval {
  project_id: string;
  can_remove: boolean;
  blockers: RemovalBlocker[];
  peers: RemovalPeer[];
  /** The origin as `host/owner/name`, or null for a folder without one. */
  repo: string | null;
  worktrees: { removable: RemovalWorktree[]; blocking: RemovalWorktree[] };
}

export interface RemovalReceipt { project_id: string; removed: true }
