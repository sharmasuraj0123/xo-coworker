// @ts-check
import { esc } from "../../core/platform/index.js";
import { xi } from "../../core/ui/icons/icon.js";
import { rtMark } from "../../core/services/runtimes.js";

/** @import { CatalogInstall, GithubInstall, ListedSkill, ProjectSkills, SkillLevel } from "../../core/platform/skills-types.js" */

/** @import { SkillLinks, SkillProblem, SkillRuntime } from "../../core/platform/skills-types.js" */

/** @import { SkillInventoryView } from "./project-settings-types.js" */

/** @param {string} action @param {string} label @param {{ primary?: boolean, disabled?: boolean }} [options] */
export function skillButton(action, label, { primary = false, disabled = false } = {}) {
  return `<button type="button" class="btn${primary ? " btn-pri" : ""}" data-skill-action="${action}"` +
    `${disabled ? " disabled" : ""}>${label}</button>`;
}

/** @param {string} title @param {string} actions @param {string} [intro] */
export const skillsHead = (title, actions, intro) => `<header class="set-ph pss-head"><div class="pss-lead">` +
  `<h2 id="ps-title" tabindex="-1">${title}</h2>` + (intro ? `<p>${intro}</p>` : "") +
  `</div><div class="pss-actions">${actions}</div></header>`;

/** @param {SkillProblem[]} problems */
const skillProblems = (problems) => problems.map(({ message }) => `<p class="rt-ferr">${esc(message)}</p>`).join("");

/** @param {string} content */
export const skillRows = (content) => `<div class="pss-rows">${content}</div>`;

const SKILL_MARK = `<span class="pss-entry-icon" aria-hidden="true">${xi("book")}</span>`;
const CHEVRON = xi("chevron-right", "pss-entry-arrow", "sm");

/** @param {string} id @param {string} label */
const runtimeLogo = (id, label) => rtMark(id) ||
  `<span class="pss-runtime-fallback" role="img" aria-label="${esc(label)}" title="${esc(label)}">${xi("terminal")}</span>`;

/** @param {ListedSkill} skill @param {SkillRuntime[]} runtimes @param {ReadonlySet<string>} openDetails */
function row(skill, runtimes, openDetails) {
  const labels = new Map(runtimes.map(({ id, label }) => [id, label]));
  const seen = new Set(skill.seen_by.map(({ runtime }) => runtime));
  const logos = [...seen].map((id) => runtimeLogo(id, labels.get(id) || id)).join("");
  const missing = runtimes.filter(({ id, project_skills }) => !seen.has(id) && (skill.level !== "project" || project_skills));
  const key = `${skill.level}:${skill.name}:${skill.seen_by[0]?.path || ""}`;
  const warning = skill.problems.length ? `<span class="pss-entry-warning" title="Skill has problems">${xi("info")}</span>` : "";
  const supported = logos ? `<span class="pss-runtime-logos" role="group" aria-label="Loaded by">${logos}</span>` : "";
  return `<li><details class="pss-skill" data-skill-detail="${esc(key)}"${openDetails.has(key) ? " open" : ""}>` +
    `<summary class="pss-entry">${SKILL_MARK}<span class="pss-entry-text"><strong class="pss-entry-name">${esc(skill.name)}</strong>` +
    (skill.description ? `<span class="pss-description">${esc(skill.description)}</span>` : "") +
    `</span><span class="pss-entry-end">${warning}${supported}${CHEVRON}</span></summary>` +
    `<div class="pss-entry-details"><p>${skill.description ? esc(skill.description) : "No description provided."}</p>` +
    (skill.source ? `<p class="pss-meta">From ${esc(skill.source.repo)} · ${esc(skill.source.commit.slice(0, 7))}</p>` : "") +
    skillProblems(skill.problems) +
    (missing.length ? `<p class="pss-meta pss-runtime-logos">Not loaded by ${missing.map(({ id, label }) =>
      runtimeLogo(id, label)).join("")}</p>` : "") +
    `</div></details></li>`;
}

/** @param {ProjectSkills} data @param {SkillLevel} level @param {string} empty @param {ReadonlySet<string>} openDetails */
function rows(data, level, empty, openDetails) {
  const items = data.skills.filter((skill) => skill.level === level).map((skill) => row(skill, data.runtimes, openDetails)).join("");
  return items ? `<ul class="pss-list" role="list">${items}</ul>` : `<p class="set-intro">${empty}</p>`;
}

/** @param {ProjectSkills} data @param {ReadonlySet<string>} openDetails */
function inventory(data, openDetails) {
  const unavailable = data.runtimes.filter(({ project_skills }) => !project_skills).map(({ label }) => label);
  const problems = data.problems.map(({ root, message }) => `<p class="rt-ferr">${esc(root)} · ${esc(message)}</p>`).join("");
  return (unavailable.length ? `<p class="set-intro">Project skills aren’t listed for ${esc(unavailable.join(", "))}.</p>` : "") +
    (data.truncated ? `<p class="set-intro">Some skills weren't listed.</p>` : "") + problems +
    `<div class="pss-inventory"><section class="set-sec"><h3>This project</h3>` +
    rows(data, "project", "No project skills found.", openDetails) + `</section>` +
    `<section class="set-sec"><h3>This machine</h3>${rows(data, "user", "No machine skills found.", openDetails)}</section>` +
    `<details class="set-sec pss-built-in" data-skill-detail="built-in"${openDetails.has("built-in") ? " open" : ""}>` +
    `<summary><h3>Built into the runtime</h3></summary>${rows(data, "system", "No built-in skills found.", openDetails)}` +
    `</details></div>`;
}

const OUTCOMES = { linked: "Linked", already_installed: "Already installed", no_home: "Runtime home unavailable",
  not_linked: "Not linked", failed: "Link failed" };

/** @param {SkillLinks} links @param {SkillRuntime[]} runtimes */
function linkNotes(links, runtimes) {
  return Object.entries(links).map(([id, value]) => {
    const label = runtimes.find((runtime) => runtime.id === id)?.label || id;
    return `<li><span class="pss-runtime-logos">${runtimeLogo(id, label)} ${OUTCOMES[value]}</span></li>`;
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
  return skillsHead("Skills", skillButton("refresh", "Refresh", { disabled: loading }) +
    skillButton("add", "Add skill", { primary: true, disabled: busy }),
    "Skills are reusable instructions for agents. See what’s available in this project and which runtimes load each skill.") +
    (busy ? `<p role="status" class="set-intro">Installing skill…</p>` : "") +
    (result ? resultHtml(result, data?.runtimes || []) : "") +
    (loading ? `<p role="status" class="set-intro">${data ? "Refreshing skills…" : "Reading skills…"}</p>` : "") +
    (error ? `<p role="alert" class="rt-ferr">${esc(error)}</p>` : "") +
    (data ? inventory(data, openDetails) : "");
}
