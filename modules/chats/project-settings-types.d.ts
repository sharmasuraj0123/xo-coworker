import type { EffortOption } from "../../core/platform/runtime-response-types.d.ts";
import type { IntelModel, IntelWorld } from "./intel-types.js";
import type { createIntel } from "./intel.js";
import type { CatalogInstall, CatalogSkill, GithubInstall, ProjectSkills, SkillPreview,
  SkillScope } from "../../core/platform/skills-types.js";
import type { ProjectCommits, ProjectMembers, SharingStatus } from "../../core/platform/project-sharing-types.js";

/** What Sharing draws from: the relay's status, the project's commits and, once it's shared, who has access. */
export interface SharingView {
  name: string;
  status: SharingStatus | null;
  commits: ProjectCommits | null;
  members: ProjectMembers | null;
  /** The server's words for a read that failed, by what was read. */
  errors: { status?: string; commits?: string; members?: string };
  /** The write under way: check, apply, share or the Space being revoked. */
  busy: string;
  /** The Space whose Revoke is being confirmed. */
  asking: string;
  draft: string;
  shareErr: string;
  /** What the last write did, or the server's words for why it didn't. */
  note: string;
  failed: string;
}

/** What Project draws from: the folder, the repository and the typed name. */
export interface RemovalView {
  project: string;
  path: string | null;
  /** The origin as `host/owner/name`, from the relay's status; null when it doesn't know one. */
  repo: string | null;
  typed: string;
  busy: string;
  note: string;
  /** The server's words for why it wouldn't remove the project, and their code. */
  failed: string;
  code: string;
}

export interface SkillInventoryView {
  data: ProjectSkills | null;
  error: string;
  loading: boolean;
  openDetails: ReadonlySet<string>;
  busy: boolean;
  result: CatalogInstall | GithubInstall | null;
}

export interface SkillInstallView {
  mode: "catalog" | "github";
  catalog: CatalogSkill[] | null;
  entry: CatalogSkill | null;
  preview: SkillPreview | null;
  selected: Set<string>;
  scope: SkillScope;
  repo: string;
  ref: string;
  reading: boolean;
  busy: boolean;
  error: string;
  code: string;
}

export interface SkillFormEvents {
  current(): SkillInstallView | null;
  preview(view: SkillInstallView): void;
  changed(): void;
  detail(key: string, open: boolean): void;
}

export type PsNote = { saving?: boolean; err?: string } | undefined;
export type PsPage = "coord" | "threads" | "usage" | "skills" | "sharing" | "project";
export type PsRuntimeOption = { id: string; label: string; usable: boolean; why: string };
export type PsRoute = { id: string; label: string; on: boolean };

export interface PsCoordinator {
  name: string;
  busy: boolean;
  runtime: string | null;
  runtimes: PsRuntimeOption[];
  rtNote: string;
  models: IntelModel[] | null;
  modelName: string;
  auto: boolean;
  model: string | null;
  effort: string | null;
  efforts: EffortOption[];
  routes: PsRoute[];
  routeLine: string;
  notes: Record<string, PsNote>;
}

export interface PsPolicy {
  allowed: string[] | null;
  default: string | null;
  preferences: string | null;
  fallback: boolean | null;
}

export interface PsThreads {
  name: string;
  ready: boolean;
  busy: boolean;
  own: PsPolicy;
  allowed: string[];
  installed: string[];
  spaceDefault: string | null;
  spaceFallback: boolean;
  spacePref: string | null;
  pref: string;
  notes: Record<string, PsNote>;
}

export interface ProjectSettingsOptions {
  world: IntelWorld;
  writes: ReturnType<typeof createIntel>["writes"];
  PROJ: (project: string) => string;
  iconOf: (project: string) => string;
}

export interface PsState {
  project: string | null;
  page: PsPage;
  busy: boolean;
  models: IntelModel[] | null;
  dms: { id: string; label: string; connected?: boolean }[];
  notes: Record<string, PsNote>;
  pref: string | null;
  back: Element | null;
}

export type PsCatalog = ReturnType<typeof createIntel>["writes"]["catalog"];

export interface PsActions {
  go(page: PsPage): void;
  close(): void;
  setModel(id: string): void;
  setEffort(effort: string): void;
  toggleAllowed(name: string): void;
  setPref(value: string): void;
  route(id: string): void;
  runtime(id: string): void;
  policy(patch: Partial<PsPolicy>, key: string): void;
}
