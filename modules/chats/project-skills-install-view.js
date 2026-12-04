// @ts-check
import { esc } from "../../core/platform/index.js";
import { xi } from "../../core/ui/icons/icon.js";
import { skillButton, skillRows, skillsHead } from "./project-skills-view.js";

/** @import { CatalogSkill, SkillScope } from "../../core/platform/skills-types.js" */

/** @import { SkillInstallView } from "./project-settings-types.js" */

const CHECK = `<span class="pss-check" aria-hidden="true">${xi("check")}</span>`;

/** @param {SkillScope[]} scopes @param {SkillScope} active @param {boolean} busy */
function scopeChoice(scopes, active, busy) {
  const choices = scopes.map((scope) => `<label class="set-row pss-choice"><input class="sr-only" type="radio"` +
      ` name="pss-scope" data-skill-scope="${scope}"` +
      `${scope === active ? " checked" : ""}${busy ? " disabled" : ""}>` +
      `<span class="pss-choice-name">${scope === "project" ? "This project" : "This machine (all projects)"}</span>` +
      `${CHECK}</label>`).join("");
  return `<fieldset class="pss-scope"><legend>Install in</legend>${skillRows(choices)}</fieldset>`;
}

/** @param {CatalogSkill} entry */
function catalogWords(entry) {
  return `<div class="set-l pss-text"><b>${esc(entry.name)}</b>` +
    (entry.description ? `<span>${esc(entry.description)}</span>` : "") +
    (entry.skills.length ? `<span>Installs ${esc(entry.skills.join(", "))}</span>` : "") + `</div>`;
}

/** @param {SkillInstallView} model */
function catalogHtml({ catalog, entry, scope, busy, reading }) {
  if (entry) return skillRows(`<div class="set-row ps-row">${catalogWords(entry)}</div>`) +
    scopeChoice(entry.scopes, scope, busy) + skillButton("install", busy ? "Installing…" : "Install", { primary: true, disabled: busy });
  if (reading) return `<p class="set-intro" role="status">Reading the catalog…</p>`;
  if (!catalog) return skillButton("catalog", "Try again");
  if (!catalog.length) return `<p class="set-intro">No skills are available in the XO catalog.</p>`;
  const choices = catalog.map((item) => `<div class="set-row ps-row">${catalogWords(item)}` +
      `<button type="button" class="btn" data-skill-catalog="${esc(item.name)}"` +
      ` aria-label="Choose ${esc(item.name)}">Choose</button></div>`).join("");
  return `<section class="set-sec"><h3>XO catalog</h3>${skillRows(choices)}</section>`;
}

/** @param {SkillInstallView} model */
function previewHtml({ preview, selected, scope, busy, code, reading }) {
  if (!preview) return "";
  const disabled = busy || reading ? " disabled" : "";
  const cards = preview.skills.map((skill, index) => `<label class="set-row pss-choice">` +
    `<input class="sr-only" type="checkbox" data-skill-choice="${esc(skill.name)}"` +
    ` aria-labelledby="pss-choice-${index}" aria-describedby="pss-info-${index}"` +
    `${selected.has(skill.name) ? " checked" : ""}${disabled}>` +
    `<span class="set-l pss-text"><b class="pss-choice-name" id="pss-choice-${index}">${esc(skill.name)}</b>` +
    `<span class="pss-choice-info" id="pss-info-${index}">` +
    (skill.description ? `<span>${esc(skill.description)}</span>` : "") +
    `<span>${esc(skill.path)} · ${skill.files} ${skill.files === 1 ? "file" : "files"}</span>` +
    (skill.has_scripts ? `<span class="pss-warning">Contains scripts agents may run.</span>` : "") +
    skill.problems.map(({ message }) => `<span class="pss-warning">${esc(message)}</span>`).join("") +
    `</span></span>${CHECK}</label>`).join("");
  const action = code === "preview_expired" ?
    skillButton("preview-again", reading ? "Previewing…" : "Preview again", { primary: true, disabled: reading }) :
    skillButton(code === "skill_exists" ? "replace" : "install",
      busy ? "Installing…" : code === "skill_exists" ? "Replace" : "Install",
      { primary: true, disabled: busy || !selected.size });
  const projectNote = `<p class="set-intro">Adds files under <code>.agents/skills</code> and links for other runtimes. ` +
    `Commit them like any project change.</p>`;
  return `<section class="set-sec"><h3>${esc(preview.repo)} <code>${esc(preview.commit.slice(0, 7))}</code></h3>` +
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
    `<label for="pss-ref">Branch or tag (optional)</label><input id="pss-ref" data-skill-ref` +
    ` value="${esc(ref)}"${reading ? " disabled" : ""}></div>` +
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
