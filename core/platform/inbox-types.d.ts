export type InboxStatus = "new" | "seen" | "done";

/** Where the Space UI opened an item; Cowork reads only project from it. */
export interface InboxLink {
  view?: string;
  project?: string;
  path?: string;
}

export interface InboxItem {
  id: string;
  ts: string;
  source: string;
  kind: string;
  title: string;
  body: string;
  project_id: string | null;
  pid?: string | null;
  link: InboxLink | null;
  url: string | null;
  status: InboxStatus;
  key: string | null;
  auto_closed?: true;
}

export interface InboxList {
  schema: number;
  updated_at: string | null;
  counts: Record<InboxStatus, number>;
  items: InboxItem[];
}

export interface InboxUpdated {
  updated: number;
  missing: string[];
}

export interface InboxDeleted {
  item_id: string;
  deleted: boolean;
}
