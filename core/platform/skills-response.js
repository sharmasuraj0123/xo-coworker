// @ts-check
import { isResponseObject } from "./http.js";
import { requestChecked } from "./response.js";

/** @import { CatalogSkill, CatalogInstall, GithubInstall } from "./skills-types.js" */

/** @import { GithubInstallInput, PreviewInput, ProjectSkills, SkillPreview } from "./skills-types.js" */

/** @param {unknown} value */
const text = (value) => typeof value === "string";
/** @param {unknown} value */
const count = (value) => typeof value === "number" && Number.isFinite(value) && value >= 0;
/** @param {unknown} value */
const description = (value) => value === null || text(value);
/** @param {unknown} value */
const problem = (value) => isResponseObject(value) && text(value.code) && text(value.message);
/** @param {unknown} value */
const problems = (value) => Array.isArray(value) && value.every(problem);
/** @param {unknown} value */
const runtime = (value) => isResponseObject(value) && text(value.id) && text(value.label) && typeof value.project_skills === "boolean";
/** @param {unknown} value */
const source = (value) => value === null || (isResponseObject(value) && text(value.repo) && text(value.commit));
/** @param {unknown} value */
const seen = (value) => isResponseObject(value) && text(value.runtime) && text(value.path);
/** @param {unknown} value */
const skill = (value) => isResponseObject(value) && text(value.name) && description(value.description)
  && (value.level === "project" || value.level === "user" || value.level === "system")
  && Array.isArray(value.seen_by) && value.seen_by.every(seen) && source(value.source) && problems(value.problems);
/** @param {unknown} value */
const rootProblem = (value) => isResponseObject(value) && problem(value) && text(value.root);
/** @param {unknown} value @returns {value is ProjectSkills} */
const inventory = (value) => isResponseObject(value) && text(value.project) && typeof value.truncated === "boolean"
  && Array.isArray(value.runtimes) && value.runtimes.every(runtime) && Array.isArray(value.skills) && value.skills.every(skill)
  && Array.isArray(value.problems) && value.problems.every(rootProblem);

/** @param {unknown} value */
const catalogRow = (value) => isResponseObject(value) && text(value.name) && description(value.description)
  && count(value.steps_total) && count(value.timeout_seconds) && Array.isArray(value.skills) && value.skills.every(text)
  && Array.isArray(value.scopes) && value.scopes.includes("global")
  && value.scopes.every((scope) => scope === "global" || scope === "project");
/** @param {unknown} value @returns {value is CatalogSkill[]} */
const catalog = (value) => Array.isArray(value) && value.every(catalogRow);
/** @param {unknown} value */
const previewRow = (value) => isResponseObject(value) && text(value.name) && description(value.description) && text(value.path)
  && count(value.files) && count(value.bytes) && typeof value.has_scripts === "boolean" && problems(value.problems);
/** @param {unknown} value @returns {value is SkillPreview} */
const preview = (value) => isResponseObject(value) && text(value.preview_id) && text(value.repo)
  && text(value.commit) && text(value.expires_at) && Array.isArray(value.skills) && value.skills.every(previewRow);

const LINK_OUTCOMES = new Set(["linked", "already_installed", "conflict", "no_home", "not_linked", "failed"]);
/** @param {unknown} value */
const links = (value) => isResponseObject(value) && Object.values(value).every((outcome) => text(outcome) && LINK_OUTCOMES.has(outcome));
/** @param {unknown} value @returns {value is CatalogInstall} */
const catalogInstall = (value) => isResponseObject(value) && text(value.name) && typeof value.ok === "boolean"
  && text(value.summary) && count(value.steps_total) && count(value.steps_run) && links(value.links);
/** @param {unknown} value */
const installed = (value) => isResponseObject(value) && text(value.name) && text(value.path) && links(value.links);
/** @param {unknown} value @returns {value is GithubInstall} */
const githubInstall = (value) => isResponseObject(value) && text(value.summary)
  && Array.isArray(value.installed) && value.installed.every(installed);

const INSTALL = "/skills/install";

/** @param {string} project @param {AbortSignal} signal */
export const readProjectSkills = (project, signal) => requestChecked(
  `/xo-projects/${encodeURIComponent(project)}/skills`, inventory, { signal });
/** @param {AbortSignal} signal */
export const readSkillCatalog = (signal) => requestChecked("/skills/catalog", catalog, { signal });
/** @param {PreviewInput} body @param {AbortSignal} signal */
export const previewSkills = (body, signal) => requestChecked("/skills/sources/preview", preview,
  { method: "POST", body, signal, timeout: 330_000 });
/** @param {CatalogSkill} entry @param {string | undefined} project @param {AbortSignal} signal */
export const installCatalogSkill = (entry, project, signal) => requestChecked(INSTALL, catalogInstall,
  { method: "POST", body: { name: entry.name, project }, signal,
    timeout: Math.min(entry.steps_total * entry.timeout_seconds + 30, 1805) * 1000 });
/** @param {GithubInstallInput} body @param {AbortSignal} signal */
export const installGithubSkills = (body, signal) => requestChecked(INSTALL, githubInstall,
  { method: "POST", body, signal, timeout: 330_000 });
