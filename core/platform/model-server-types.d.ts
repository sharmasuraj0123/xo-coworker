export interface Address { base_url: string; key?: string }
export interface FoundServer { base_url: string; kind: string; title: string }
export interface Model { id: string; window: number | null }
export interface SavedServer extends FoundServer {
  name: string;
  provider_id: string;
  has_key: boolean;
  models: Model[];
}
export interface CheckedServer extends FoundServer {
  fix: string | null;
  models: (Model & { fix: string | null })[];
}
export interface TriedModel { model: string; tools: boolean; fix: string | null; window: number | null }
export type ModelStatus = { id: string; status: "ok" } | { id: string; status: "error"; fix: string };
