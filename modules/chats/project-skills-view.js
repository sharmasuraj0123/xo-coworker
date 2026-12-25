// @ts-check
import { esc } from "../../core/platform/index.js";
import { xi } from "../../core/ui/icons/icon.js";
import { rtMark } from "../../core/services/runtimes.js";

/** @import { CatalogInstall, GithubInstall, ListedSkill, ProjectSkills, SkillLevel } from "../../core/platform/skills-types.js" */

/** @import { SkillLinks, SkillProblem, SkillRuntime } from "../../core/platform/skills-types.js" */

/** @import { SkillInventoryView } from "./project-settings-types.js" */

/** @type {Record<string, string>} */
const ICON_OF = { add: "plus", install: "download", replace: "download", catalog: "retry", back: "chevron-left" };

/** @param {string} action @param {string} label @param {{ primary?: boolean, disabled?: boolean }} [options] */
export function skillButton(action, label, { primary = false, disabled = false } = {}) {
  return `<button type="button" class="btn${primary ? " btn-pri" : ""}" data-skill-action="${action}"` +
    `${disabled ? " disabled" : ""}>${ICON_OF[action] ? xi(ICON_OF[action]) : ""}${label}</button>`;
}

/** @param {string} action @param {string} label @param {string} icon @param {boolean} [disabled] */
const skillIconButton = (action, label, icon, disabled = false) => `<button type="button" class="pss-icon"` +
  ` data-skill-action="${action}" aria-label="${label}" title="${label}"${disabled ? " disabled" : ""}>${xi(icon)}</button>`;

/** @param {string} title @param {string} actions */
export const skillsHead = (title, actions) => `<header class="set-ph pss-head">` +
  `<h2 id="ps-title" tabindex="-1">${title}</h2><div class="pss-actions">${actions}</div></header>`;

/** @param {SkillProblem[]} problems */
const skillProblems = (problems) => problems.map(({ message }) => `<p class="rt-ferr">${esc(message)}</p>`).join("");

/** @param {string} content */
export const skillRows = (content) => `<div class="pss-rows">${content}</div>`;

/** The tile every skill row leads with: the Skills page's own icon. */
export const SKILL_TILE = `<span class="pss-tile" aria-hidden="true">${xi("package-up")}</span>`;

/** @param {string} id @param {string} label @param {boolean} [warn] */
const runtimeLogo = (id, label, warn = false) => {
  const logo = rtMark(id) ||
    `<span class="pss-runtime-fallback" role="img" aria-label="${esc(label)}" title="${esc(label)}">${xi("terminal")}</span>`;
  return warn ? `<span class="pss-chip is-warn" title="${esc(label)} loads a different skill with this name">${logo}` +
    `${xi("warning", "", "xs")}</span>` : logo;
};

/** A description longer than this may be cut off in its row, so an open row repeats it whole. */
const LONG = 64;

/** @param {ListedSkill} skill @param {SkillRuntime[]} runtimes @param {ReadonlySet<string>} openDetails */
function row(skill, runtimes, openDetails) {
  const labels = new Map(runtimes.map(({ id, label }) => [id, label]));
  const seen = new Set(skill.seen_by.map(({ runtime }) => runtime));
  const logos = [...seen].map((id) => runtimeLogo(id, labels.get(id) || id)).join("");
  const missing = runtimes.filter(({ id, project_skills }) => !seen.has(id) && (skill.level !== "project" || project_skills));
  const key = `${skill.level}:${skill.name}:${skill.seen_by[0]?.path || ""}`;
  const warning = skill.problems.length ? `<span class="pss-entry-warning" role="img" aria-label="Has problems"` +
    ` title="Has problems">${xi("warning")}</span>` : "";
  const supported = logos ? `<span class="pss-runtime-logos" role="group" aria-label="Loaded by">${logos}</span>` : "";
  return `<li><details class="pss-skill" data-skill-detail="${esc(key)}"${openDetails.has(key) ? " open" : ""}>` +
    `<summary class="pss-entry">${SKILL_TILE}<span class="pss-entry-text"><strong class="pss-entry-name">${esc(skill.name)}</strong>` +
    `<span class="pss-description">${skill.description ? esc(skill.description) : "No description"}</span>` +
    `</span><span class="pss-entry-end">${warning}${supported}</span></summary>` +
    `<div class="pss-entry-details">${(skill.description?.length || 0) > LONG ? `<p>${esc(skill.description)}</p>` : ""}` +
    (skill.source ? `<p class="pss-meta">From ${esc(skill.source.repo)} · ${esc(skill.source.commit.slice(0, 7))}</p>` : "") +
    (skill.seen_by[0] ? `<p class="pss-meta">${esc(skill.seen_by[0].path)}</p>` : "") +
    skillProblems(skill.problems) +
    (missing.length ? `<p class="pss-meta pss-runtime-logos">Not loaded by ${missing.map(({ id, label }) =>
      runtimeLogo(id, label)).join("")}</p>` : "") +
    `</div></details></li>`;
}

/** @param {ProjectSkills} data @param {SkillLevel} level @param {string} empty @param {ReadonlySet<string>} openDetails */
function rows(data, level, empty, openDetails) {
  const items = data.skills.filter((skill) => skill.level === level).map((skill) => row(skill, data.runtimes, openDetails)).join("");
  return items ? `<ul class="pss-list" role="list">${items}</ul>` : `<p class="pss-empty">${empty}</p>`;
}

/** @param {string[]} names */
function namesLine(names) {
  const shown = names.slice(0, 3).map(esc).join(", ");
  return names.length > 3 ? `${shown} and ${names.length - 3} more` : shown;
}

/** @param {ProjectSkills} data @param {ReadonlySet<string>} openDetails */
function builtIn(data, openDetails) {
  const names = data.skills.filter(({ level }) => level === "system").map(({ name }) => name);
  if (!names.length) return "";
  return `<details class="pss-built-in" data-skill-detail="built-in"${openDetails.has("built-in") ? " open" : ""}>` +
    `<summary>${xi("chevron-right", "pss-built-in-arrow", "sm")}<span><b>Built into the runtime:</b> ${namesLine(names)}</span>` +
    `</summary>${rows(data, "system", "", openDetails)}</details>`;
}

/** @param {ProjectSkills} data @param {ReadonlySet<string>} openDetails */
function inventory(data, openDetails) {
  const unavailable = data.runtimes.filter(({ project_skills }) => !project_skills).map(({ label }) => label);
  const problems = data.problems.map(({ root, message }) => `<p class="rt-ferr">${esc(root)} · ${esc(message)}</p>`).join("");
  return problems + `<div class="pss-inventory"><section class="set-sec"><h3>This project</h3>` +
    rows(data, "project", "No skills in this project yet.", openDetails) +
    (unavailable.length ? `<p class="pss-empty">Project skills aren’t listed for ${esc(unavailable.join(", "))}.</p>` : "") +
    `</section><section class="set-sec"><h3>This machine</h3>${rows(data, "user", "No skills on this machine.", openDetails)}` +
    `</section>${builtIn(data, openDetails)}` +
    (data.truncated ? `<p class="pss-empty">Some skills weren't listed.</p>` : "") + `</div>`;
}

const OUTCOMES = { linked: "Linked", already_installed: "Already installed",
  conflict: "Keeps loading a different skill with this name", no_home: "Runtime home unavailable",
  not_linked: "Not linked", failed: "Link failed" };

/** @param {SkillLinks} links @param {SkillRuntime[]} runtimes */
function linkNotes(links, runtimes) {
  return Object.entries(links).map(([id, value]) => {
    const label = runtimes.find((runtime) => runtime.id === id)?.label || id;
    return `<li class="pss-runtime-logos${value === "conflict" ? " is-warn" : ""}">` +
      `${runtimeLogo(id, label, value === "conflict")} ${OUTCOMES[value]}</li>`;
  }).join("");
}

/** @param {CatalogInstall | GithubInstall} result @param {SkillRuntime[]} runtimes */
function resultHtml(result, runtimes) {
  const notes = "installed" in result
    ? result.installed.map(({ name, links }) => `<li><b>${esc(name)}</b><ul>${linkNotes(links, runtimes)}</ul></li>`).join("")
    : linkNotes(result.links, runtimes);
  const failed = "ok" in result && !result.ok;
  return `<div class="${failed ? "rt-ferr" : "pss-result"}" role="${failed ? "alert" : "status"}">` +
    `<p>${esc(result.summary)}</p>${notes ? `<ul>${notes}</ul>` : ""}</div>`;
}

/** @param {SkillInventoryView} view */
export function projectSkillsHtml({ data, error, loading, openDetails, busy, result }) {
  return skillsHead("Skills", skillIconButton("refresh", "Refresh", "sync", loading) +
    skillButton("add", "Add skill", { disabled: busy })) +
    (busy ? `<p role="status" class="set-intro">Installing skill…</p>` : "") +
    (result ? resultHtml(result, data?.runtimes || []) : "") +
    (loading && !data ? `<p role="status" class="set-intro">Reading skills…</p>` : "") +
    (loading && data ? `<p role="status" class="sr-only">Refreshing skills…</p>` : "") +
    (error ? `<p role="alert" class="rt-ferr">${esc(error)}</p>` : "") +
    (data ? inventory(data, openDetails) : "");
}
