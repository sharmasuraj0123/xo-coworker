// @ts-check
import { esc } from "../../core/platform/index.js";
import { xi } from "../../core/ui/icons/icon.js";
import { SKILL_TILE, skillButton, skillRows, skillsHead } from "./project-skills-view.js";

/** @import { CatalogSkill, PreviewSkill, SkillScope } from "../../core/platform/skills-types.js" */

/** @import { SkillInstallView } from "./project-settings-types.js" */

const CHECK = `<span class="pss-check" aria-hidden="true">${xi("check")}</span>`;

/** Preview problems that stop a skill from being installed; the rest are notes. */
const BLOCKING_PROBLEMS = new Set(["unsafe_link", "skill_too_large", "bad_name", "duplicate_name"]);

/** @param {PreviewSkill} skill */
const installable = (skill) => !skill.problems.some(({ code }) => BLOCKING_PROBLEMS.has(code));

/** @param {SkillScope[]} scopes @param {SkillScope} active @param {boolean} busy */
function scopeChoice(scopes, active, busy) {
  const choices = scopes.map((scope) => `<label class="pss-choice"><input class="sr-only" type="radio"` +
      ` name="pss-scope" data-skill-scope="${scope}"` +
      `${scope === active ? " checked" : ""}${busy ? " disabled" : ""}>` +
      `<span class="pss-choice-name">${scope === "project" ? "This project" : "This machine (all projects)"}</span>` +
      `${CHECK}</label>`).join("");
  return `<fieldset class="set-sec pss-scope"><legend>Install in</legend>${skillRows(choices)}</fieldset>`;
}

/** @param {CatalogSkill} entry */
function catalogWords(entry) {
  return `<span class="pss-entry-text"><strong class="pss-entry-name">${esc(entry.name)}</strong>` +
    `<span class="pss-description">${entry.description ? esc(entry.description) : "No description"}</span></span>`;
}

/** @param {SkillInstallView} model */
function catalogHtml({ catalog, entry, scope, busy, reading }) {
  if (entry) {
    return `<section class="set-sec"><h3>XO catalog</h3>${skillRows(`<div class="pss-entry is-static">${SKILL_TILE}` +
      `${catalogWords(entry)}</div>`)}` +
      (entry.skills.length ? `<p class="pss-empty">Installs ${esc(entry.skills.join(", "))}</p>` : "") + `</section>` +
      scopeChoice(entry.scopes, scope, busy) + skillButton("install", busy ? "Installing…" : "Install", { primary: true, disabled: busy });
  }
  if (reading) return `<p class="set-intro" role="status">Reading the catalog…</p>`;
  if (!catalog) return skillButton("catalog", "Try again");
  if (!catalog.length) return `<p class="set-intro">No skills are available in the XO catalog.</p>`;
  const choices = catalog.map((item) => `<button type="button" class="pss-entry" data-skill-catalog="${esc(item.name)}">` +
      `${SKILL_TILE}${catalogWords(item)}<span class="pss-entry-end">${xi("chevron-right", "pss-entry-arrow", "sm")}</span>` +
      `</button>`).join("");
  return skillRows(choices);
}

/** @param {PreviewSkill} skill @param {number} index @param {boolean} checked @param {boolean} locked */
function previewChoice(skill, index, checked, locked) {
  const blocked = !installable(skill);
  return `<label class="pss-choice${blocked ? " is-blocked" : ""}">` +
    `<input class="sr-only" type="checkbox" data-skill-choice="${esc(skill.name)}"` +
    ` aria-labelledby="pss-choice-${index}" aria-describedby="pss-info-${index}"` +
    `${checked && !blocked ? " checked" : ""}${locked || blocked ? " disabled" : ""}>` +
    `<span class="pss-choice-text"><b class="pss-choice-name" id="pss-choice-${index}">${esc(skill.name)}</b>` +
    `<span class="pss-choice-info" id="pss-info-${index}">` +
    (skill.description ? `<span>${esc(skill.description)}</span>` : "") +
    `<span class="pss-meta">${esc(skill.path)} · ${skill.files} ${skill.files === 1 ? "file" : "files"}</span>` +
    (skill.has_scripts ? `<span class="pss-warning">Contains scripts agents may run.</span>` : "") +
    skill.problems.map(({ code, message }) =>
      `<span class="${BLOCKING_PROBLEMS.has(code) ? "pss-warning" : "pss-meta"}">${esc(message)}</span>`).join("") +
    (blocked ? `<span class="pss-warning">Can’t be installed.</span>` : "") +
    `</span></span>${CHECK}</label>`;
}

/** @param {SkillInstallView} model */
function previewHtml({ preview, selected, scope, busy, code, reading }) {
  if (!preview) return "";
  const cards = preview.skills.map((skill, index) => previewChoice(skill, index, selected.has(skill.name), busy || reading)).join("");
  const label = busy ? "Installing…" : code === "skill_exists" ? "Replace" : code === "install_failed" ? "Retry" : "Install";
  const action = code === "preview_expired" ?
    skillButton("preview-again", reading ? "Previewing…" : "Preview again", { primary: true, disabled: reading }) :
    skillButton(code === "skill_exists" ? "replace" : "install", label, { primary: true, disabled: busy || !selected.size });
  const projectNote = `<p class="pss-empty">Adds files under <code>.agents/skills</code> and links for other runtimes. ` +
    `Commit them like any project change.</p>`;
  return `<section class="set-sec"><h3>${esc(preview.repo)} · <code>${esc(preview.commit.slice(0, 7))}</code></h3>` +
    skillRows(cards) + `</section>` +
    scopeChoice(["project", "global"], scope, busy || reading) +
    (scope === "project" ? projectNote : "") +
    action;
}

/** @param {SkillInstallView} model */
function githubHtml(model) {
  const { repo, ref, preview, reading } = model;
  if (preview) return previewHtml(model);
  return `<form data-skill-preview-form class="pss-form"><div class="field">` +
    `<label for="pss-repo">GitHub repository</label><input id="pss-repo" data-skill-repo required placeholder="owner/repo or GitHub URL"` +
    ` value="${esc(repo)}"${reading ? " disabled" : ""}></div><div class="field">` +
    `<label for="pss-ref">Branch or tag (optional)</label><input id="pss-ref" data-skill-ref aria-describedby="pss-ref-hint"` +
    ` value="${esc(ref)}"${reading ? " disabled" : ""}>` +
    `<p class="pss-meta" id="pss-ref-hint">For a branch with “/” in its name, enter it here and the repository as owner/repo.</p></div>` +
    `<button type="submit" class="btn btn-pri"${reading ? " disabled" : ""}>${reading ? "Previewing…" : "Preview"}</button></form>`;
}

/** @param {SkillInstallView} model */
export function skillInstallHtml(model) {
  const { mode, entry, preview, busy, error } = model;
  const choosing = !entry && !preview;
  return skillsHead("Add skill", skillButton("back", "Back", { disabled: busy })) +
    (choosing ? `<div class="pss-actions pss-sources" role="group" aria-label="Skill source">` +
      `<button type="button" class="btn" data-skill-action="catalog" aria-pressed="${mode === "catalog"}">XO catalog</button>` +
      `<button type="button" class="btn" data-skill-action="github" aria-pressed="${mode === "github"}">GitHub</button></div>` : "") +
    (error ? `<p role="alert" class="rt-ferr">${esc(error)}</p>` : "") +
    (busy ? `<p role="status" class="set-intro">Installing skill…</p>` : "") +
    (mode === "catalog" ? catalogHtml(model) : githubHtml(model));
}
