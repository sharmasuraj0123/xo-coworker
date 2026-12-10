/** "file" when saved through Settings, "env" when the server's environment sets it. */
export type ComposioKeySource = "file" | "env" | null;

export interface ComposioKeyState {
  key_configured: boolean;
  key_source: ComposioKeySource;
}

/** ACTIVE once connected on the Composio account; NEEDS_KEY while no key is saved. */
export interface ComposioToolkit {
  id: string;
  slug: string;
  display_name: string;
  schemes: string[];
  status: string;
  connected_account_id: string | null;
  scheme: string | null;
  supports_action_prefs: boolean;
  alias: string | null;
  account_count: number;
  /** Whether this Space uses it: a connection is account-wide, its use here is not. */
  workspace_enabled: boolean;
  pinned_account_ids: string[];
}

export interface ComposioToolkits extends ComposioKeyState {
  toolkits: ComposioToolkit[];
  max_accounts_per_toolkit: number;
}

export interface ComposioConnectStarted {
  auth_url: string;
  connection_request_id: string;
  alias: string | null;
}

export interface ComposioConnectStatus {
  status: string;
  connected_account_id?: string | null;
  error?: string | null;
}

export interface ComposioAccount {
  connected_account_id: string;
  status: string;
  alias?: string | null;
  created_at?: string | null;
  is_disabled?: boolean;
  /** This Space uses it. */
  pinned: boolean;
  is_default: boolean;
}

export interface ComposioAccounts {
  accounts: ComposioAccount[];
  workspace_enabled: boolean;
  max_accounts_per_toolkit: number;
}

export interface ComposioScope {
  toolkit: string;
  workspace_enabled: boolean;
  pinned_account_ids: string[];
}

export interface ComposioTool {
  slug: string;
  name: string;
  description: string;
  enabled: boolean;
  category?: string;
}

export interface ComposioTools { tools: ComposioTool[] }

export interface ComposioPrefs { actions: Record<string, boolean> }
