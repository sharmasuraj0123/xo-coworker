export type SkillProblem = { code: string; message: string };
export type SkillLevel = "project" | "user" | "system";
export type SkillScope = "project" | "global";
export type SkillRuntime = { id: string; label: string; project_skills: boolean };
export type ListedSkill = {
  name: string;
  description: string | null;
  level: SkillLevel;
  seen_by: { runtime: string; path: string }[];
  source: { repo: string; commit: string } | null;
  problems: SkillProblem[];
};

export type ProjectSkills = {
  project: string;
  runtimes: SkillRuntime[];
  skills: ListedSkill[];
  problems: (SkillProblem & { root: string })[];
  truncated: boolean;
};

export type CatalogSkill = {
  name: string;
  description: string | null;
  steps_total: number;
  timeout_seconds: number;
  scopes: SkillScope[];
  skills: string[];
};

export type PreviewInput = { repo: string; ref?: string };
export type PreviewSkill = {
  name: string;
  description: string | null;
  path: string;
  files: number;
  bytes: number;
  has_scripts: boolean;
  problems: SkillProblem[];
};
export type SkillPreview = {
  preview_id: string;
  repo: string;
  commit: string;
  expires_at: string;
  skills: PreviewSkill[];
};

export type LinkOutcome = "linked" | "already_installed" | "conflict" | "no_home" | "not_linked" | "failed";
export type SkillLinks = Record<string, LinkOutcome>;
export type CatalogInstall = {
  name: string;
  ok: boolean;
  summary: string;
  steps_total: number;
  steps_run: number;
  links: SkillLinks;
};
export type GithubInstall = { installed: { name: string; path: string; links: SkillLinks }[]; summary: string };
export type GithubInstallInput = { preview_id: string; skills: string[]; project?: string; replace?: true };
