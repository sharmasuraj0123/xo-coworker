export interface VercelStatus {
  status: "connected" | "needs_auth" | "failed";
  valid?: boolean;
  auth_method?: string;
  username?: string;
  name?: string;
  email?: string;
  avatar_url?: string;
  error?: string;
}

export interface VercelSignIn {
  auth_url: string;
  state: string;
  redirect_uri: string;
  reachable_callback: boolean;
  instructions?: string;
  exchange_url?: string;
}

export interface MagicPathUser { id: string; name: string; email: string }

export interface MagicPathStatus {
  skill_installed: boolean;
  cli_installed: boolean;
  cli_version: string | null;
  logged_in: boolean;
  user: MagicPathUser | null;
}

export interface MagicPathSetup { ok: boolean; summary: string }
export interface MagicPathLogin { login_url: string; instructions?: string }
export interface MagicPathLoggedIn { ok: true; user: MagicPathUser | null }
export interface MagicPathLoggedOut { ok: true; logged_in: false }

export type DriveKind = "gdrive" | "onedrive";

export interface DriveRemote { name: string; type: string; complete: boolean }
export interface DriveRemotes { remotes: DriveRemote[] }
export interface DriveSessionStarted { session_id: string; status: "pending" }

export interface DriveSession {
  status: "pending" | "awaiting_oauth" | "completed" | "failed" | "cancelled";
  auth_url?: string;
  needs_manual_code?: boolean;
  remote_name?: string;
  error?: string;
}

export interface Done { ok: true }
