// @ts-check

export type SessionTool = { name: string; calls: number; errors: number };
export type SessionSubagent = { id: string; tokens: number; turns: number; cost: number | null; cost_known: boolean };
export type SessionRow = {
  id: string;
  key: string;
  agent: string;
  project: string;
  project_path: string;
  started_at: string;
  duration_sec: number;
  model: string;
  turns: number;
  /** Null when its usage is unknown: prompts were sent but no model call was recorded. */
  tokens: number | null;
  fresh: number | null;
  output: number | null;
  cache_read: number | null;
  cache_write: number | null;
  /** Null when its runtime reports no cost; set but not known when only part of it was priced. */
  cost: number | null;
  cost_known: boolean;
  tools: SessionTool[];
  subagents: SessionSubagent[];
};
export type SessionDayModel = { day: string; agent: string; tokens: number; cost: number | null };
export type SessionDay = { day: string; agent: string; session_key: string; tokens: number };
export type SessionSource = { id: string; label: string };
export type SessionsReport = {
  sources: SessionSource[];
  sessions: SessionRow[];
  daily_models: SessionDayModel[];
  daily_sessions: SessionDay[];
};
