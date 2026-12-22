export type Kind = "image" | "page" | "doc" | "data" | "code" | "link" | "branch";
export interface MadeFile { name?: string; path?: string; type?: string; title?: string | null; bytes?: number | null }
export interface Made {
 key: string; id?: string; server?: boolean; tid: string | null; project: string | undefined; threadTitle: string; title: string | null;
 path: string; name: string; type: string; bytes: number | null; kind: Kind; at: number; pinned: boolean; exists?: boolean;
 goneAt?: string | null; source?: string | null;
 /** Removed, still on its card until its Undo runs out (that moment, ms since epoch). */
 removing?: number;
 url?: string | null; git?: MadeRow["git"]; turn?: string | null; fileProject?: string | null; rel?: string | null; chat?: string | null;
}
export interface MadeThread { id: string; project: string; title?: string; lastAt: number; outputs?: MadeFile[] }
export type MadeRow = import("./row-types").MadeRow;
/** What the panel's Artifacts tab reads: the made things of a project (every project's for null), and where a view is. */
export interface ArtifactsTabDeps {
  madeOf(project: string | null): Made[];
  projectOf(view: string): string | null;
  threadOf(view: string): string | null;
  previews: TabPreviews;
  announce(message: string): void;
}
/** The previews the tab draws: read once, kept by key, the tab repainted as each lands. */
export interface TabPreviews {
  thumbs: Map<string, string>;
  texts: Map<string, Preview | null>;
  loadThumbs(items: Made[]): unknown;
  loadTexts(items: Made[]): void;
}
export interface Group { id: string; label: string; items: Made[] }
export type Preview = { kind: "doc"; title: string | null; text: string } | { kind: "lines"; lines: string[] };
