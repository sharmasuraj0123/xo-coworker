// @ts-check
import { esc, space } from "../../core/platform/index.js";
import { read, write } from "../../core/platform/storage.js";
import { PHONE } from "../../core/platform/viewport.js";
import { readRuntimeModels } from "./runtime-models.js";
import { xi } from "../../core/ui/icons/icon.js";
import { ICON } from "../../core/ui/icons/names.js";
import { redraw } from "../../core/ui/redraw.js";
import { rovingTab } from "../../core/ui/a11y/keynav.js";
import { rtMark, rtName, effortOptions, pinOf } from "../../core/services/runtimes.js";
import { modelName } from "./model-name.js";

/** @typedef {import("./setup-types").SetupState} SetupState @typedef {import("./setup-types").SetupDependencies} SetupDependencies @typedef {import("./setup-types").Model} Model @typedef {import("./setup-types").Runtime} Runtime */

/** @type {Record<string, [string, string, string]>} */
export const MODE_WORDS = {
  plan: ["Plan only", "Looks around and suggests a plan. Changes nothing.", "lightbulb"],
  ask: ["Ask first", "Checks with you before every step.", "question"],
  accept_edits: ["Edits", "Edits files on its own, checks with you for the rest.", "edit"],
  auto: ["Auto", "Works on its own; a safety check holds back anything risky.", "shield-check"],
  deny_unasked: ["Rules only", "Does only what your saved rules allow.", "rules"],
};
const MODE_ORDER = Object.keys(MODE_WORDS);

const PREFS = "cv-chat-prefs";
export const store = { get: () => read(PREFS, JSON.parse, {}), set: (/** @type {Record<string, string | null>} */ v) => write(PREFS, JSON.stringify(v)) };

/** @param {SetupState} C @param {() => void} updated */
function setupCatalog(C, updated) {
  /** @type {Map<string, number>} each runtime's read count: a read that started before its models changed is dropped */
  const revisions = new Map();
  /** @param {string | null} agent */
  async function ensureModels(agent, { again = false } = {}) {
    if (!agent) return;
    if (again && C.failed.has(agent)) { C.failed.delete(agent); C.models.delete(agent); }
    if (C.models.has(agent)) return;
    C.models.set(agent, []);
    const revision = revisions.get(agent) || 0;
    const current = () => revision === (revisions.get(agent) || 0);
    try {
      const models = await readRuntimeModels(agent);
      if (!current()) return;
      C.models.set(agent, models);
      C.read.add(agent);
    } catch (err) { if (current()) C.failed.set(agent, (/** @type {Error} */ (err)).message || "no answer"); }
    updated();
  }
  /** @param {string} agent */
  function invalidate(agent) {
    revisions.set(agent, (revisions.get(agent) || 0) + 1);
    C.models.delete(agent);
    C.read.delete(agent);
    C.failed.delete(agent);
  }
  return { ensureModels, invalidate };
}

/** @param {SetupState} C @param {SetupDependencies} deps */
export function createSetup(C, { world, schedule, runtime, feature, cliName }) {
  const { ensureModels, invalidate } = setupCatalog(C, () => { renderSetup(); schedule(); });
  /** The modes a runtime offers that this picker can name (never "bypass": plain chat refuses it). @param {Runtime | null} rt */
  const modesOf = (rt) => ((feature(rt, "permissions.mode") || {}).values || []).filter((m) => Object.hasOwn(MODE_WORDS, m));
  function setup() {
    const p = C.prefs;
    const rt = runtime(p.agent) || runtime(null);
    const agent = rt ? rt.name : null;
    const modes = modesOf(rt);
    const mode = modes.includes(/** @type {string} */ (p.mode)) ? p.mode : modes.includes("auto") ? "auto" : modes[0] || null;
    const pin = pinOf(C.models.get(agent) || [], p.model || null); let model = pin.model, gone = null, unsure = null;
    if (model && !(C.read.has(agent) && offered(agent).some((m) => m.id === model && !m.unavailable))) {
      if (C.read.has(agent)) gone = model; else unsure = { model, failed: C.failed.has(agent) };
      model = null;
    }
    return { rt, agent, model, gone, unsure, effort: p.effort || pin.implied, mode, modes };
  }
  /** @param {string | null} agent */
  const offered = (agent) => (C.models.get(agent) || []).filter((m) => m.unavailable || m.offered);
  /** The efforts the model (else the agent's default model) takes, as its CLI lists them. @param {ReturnType<typeof setup>} st */
  function optionsFor(st) {
    const list = C.models.get(st.agent) || [];
    return effortOptions(list.find((x) => x.id === st.model) || list.find((x) => x.is_default));
  }
  /** @param {ReturnType<typeof setup>} st */
  const effortsFor = (st) => optionsFor(st).map((o) => o.id);
  /** A runtime's models changed (its model servers): read them again, now if the setup shows them. @param {string} agent */
  function refreshModels(agent) {
    invalidate(agent);
    if (C.pop.open && setup().agent === agent) { renderSetup(); void ensureModels(agent); }
  }

  /** @param {Model} m */
  const modelDesc = (m) => (m.description || "").replace(/\.$/, "");

  /** @param {HTMLElement} anchor */
  async function openSetup(anchor, part = "model") {
    const pop = /** @type {HTMLElement} */ (document.getElementById("cs-pop"));
    if (C.pop.open) C.pop.anchor?.setAttribute("aria-expanded", "false");
    C.pop = { open: true, anchor, part };
    anchor?.setAttribute("aria-expanded", "true");
    // shown (unseen) before it is measured, so it opens where it belongs the first time
    pop.style.visibility = "hidden";
    pop.hidden = false;
    renderSetup();
    pop.style.visibility = "";
    pop.focus({ preventScroll: true });
    const st = setup();
    if (st.agent) await ensureModels(st.agent, { again: true });
  }
  const CHECK = xi("check", "iq-ck"), GO = xi("arrow-right", "iq-go");
  /** @param {string} [page] */
  function renderSetup(page) {
    const pop = /** @type {HTMLElement} */ (document.getElementById("cs-pop"));
    if (!C.pop.open) return;
    if (page) C.pop.part = page;
    const st = setup();
    const rts = world.state.runtimes || [];
    const list = C.models.get(st.agent) || [];
    const def = list.find((m) => m.is_default) || null;
    const choices = offered(st.agent);
    const defaultName = modelName(list, null);
    const defaultChoice = def && choices.find((m) => m.name === defaultName);
    const options = optionsFor(st);
    const chosen = options.find((o) => o.id === st.effort) || null, effort = chosen ? chosen.id : null;
    const modes = st.modes;
    /** @param {string} attr @param {string} id @param {string} name @param {string} desc @param {boolean} on @param {boolean} first */
    const row = (attr, id, name, desc, on, first, disabled = false) =>
      `<div class="iq-row${on ? " is-sel" : ""}" role="radio" aria-checked="${on}"${rovingTab(on, first)} ${attr}="${esc(id)}"` +
      `${disabled ? ' aria-disabled="true" data-model-unavailable' : ""}${desc ? ` title="${esc(desc)}"` : ""}>` +
      `<span class="iq-n">${esc(name)}</span>${desc ? `<span class="iq-tr">${esc(desc)}</span>` : ""}${CHECK}</div>`;
    const agents = rts.length > 1 ? `<div class="iq-sec"><p class="iq-lab" id="cs-agent-l">Agent</p><div class="iq-opts" role="radiogroup" aria-labelledby="cs-agent-l">${rts.map((r, i) => {
      const on = r.name === st.agent;
      return `<button type="button" class="iq-opt${on ? " is-sel" : ""}" role="radio" aria-checked="${on}"${rovingTab(on, i === 0 && !rts.some((x) => x.name === st.agent))} data-cs-agent="${esc(r.name)}"><span class="iq-mk">${rtMark(r.name) || ""}</span><span class="iq-n">${esc(rtName(r.name))}</span>${CHECK}</button>`;
    }).join("")}</div></div>` : "";
    // why the list holds only the default, whenever it does: gone, unread (with the reason), or still checking
    const why = st.gone ? `“${esc(st.gone)}” isn't offered by ${esc(cliName(st.agent))} any more, so a new chat uses its default model.`
      : C.failed.has(st.agent) ? `Couldn't read ${esc(cliName(st.agent))}'s models: ${esc((/** @type {string} */ (C.failed.get(st.agent))).replace(/[.\s]+$/, ""))}. ${st.unsure ? `“${esc(st.unsure.model)}” isn't confirmed, so a` : "A"} new chat uses its default model. Open this again to try again.`
      : st.unsure ? `Checking that “${esc(st.unsure.model)}” is still offered… until then a new chat uses its default.` : "";
    const models = `<div class="iq-sec"><p class="iq-lab" id="cs-model-l">Model</p><div class="iq-list" role="radiogroup" aria-labelledby="cs-model-l">` +
      (defaultChoice ? "" : row("data-cs-model", "", defaultName, def ? modelDesc(def) : "Model not reported", !st.model, false)) +
      choices.map((m) => row("data-cs-model", m.id, m.name ?? m.id, m.unavailable || modelDesc(m),
        m.id === st.model || (!st.model && m === defaultChoice), false, !!m.unavailable)).join("") +
      `</div>${why ? `<p class="iq-rl" role="status">${why}</p>` : ""}</div>`;
    const thinking = options.length ? `<div class="iq-sec"><p class="iq-lab" id="cs-e-l">Thinking</p><div class="iq-route iq-depth" role="radiogroup" aria-labelledby="cs-e-l">${options.map((o, i) =>
      `<button type="button" role="radio" aria-checked="${o.id === effort}"${rovingTab(o.id === effort, i === 0 && !effort)} data-cs-effort="${esc(o.id)}">${esc(o.label)}</button>`).join("")}</div><p class="iq-rl">${esc(chosen ? chosen.description || "" : "The model's own default until you pick one.")}</p></div>` : "";
    const count = world.state.projects.filter((p) => p.kind === "project").length;
    const reach = `All ${count} ${count === 1 ? "project" : "projects"}`;
    const agentLink = rts.length > 1 ? `<div class="iq-items">` +
      `<button type="button" class="iq-item" data-cs-page="agent" aria-haspopup="true">` +
      `<span class="iq-k">Agent</span><span class="iq-v">${st.agent ? rtMark(st.agent) || "" : ""}${esc(rtName(st.agent))}</span>` +
      `${xi("chevron-right", "iq-go")}</button></div>` : "";
    /** @param {string} attrs @param {string} icon @param {string} name @param {string} meta @param {string} end */
    const place = (attrs, icon, name, meta, end) => `<button type="button" class="iq-row${end === CHECK ? " is-sel" : ""}" ${attrs}>` +
      `<span class="iq-ic" aria-hidden="true">${icon}</span><span class="iq-n">${name}</span><span class="iq-tr">${meta}</span>${end}</button>`;
    const chat = place(`data-cs-chat aria-current="true" title="Ask anything; @ a project to work in its folder"`, ICON.thread, "Chat", "Ask anything", CHECK);
    const workspace = place(`data-cs-ws title="Ask how your projects are doing, or hand out work"`, ICON.workspace, "Workspace", reach, GO);
    const lists = {
      agent: () => `<header class="iq-h"><button type="button" class="iq-hb" data-cs-page="model"` +
        ` aria-label="Back to model and thinking">${xi("chevron-left")}</button>` +
        `<h2 id="cs-hh">Agent <span>for a new chat</span></h2></header>${agents}` +
        `<footer class="iq-f"><span>Used for your next new chat.</span>` +
        `<button type="button" class="iq-back" data-cs-page="model">Back</button></footer>`,
      to: () => `<div class="iq-list">${chat}${workspace}</div>`,
      mode: () => `<header class="iq-h"><h2 id="cs-hh">How much should it do on its own?</h2></header>` + (!modes.length ? `<p class="iq-rl">This agent doesn't say what it may do on its own; it uses its default.</p>`
        : `<div class="iq-list" role="radiogroup" aria-labelledby="cs-hh">${[...modes].sort((a, b) => (MODE_ORDER.indexOf(a) + 1 || 99) - (MODE_ORDER.indexOf(b) + 1 || 99)).map((m, i) => {
          const [name, desc, ic] = MODE_WORDS[m] || [m, "", "lock"], on = m === st.mode;
          return `<div class="iq-row cs-mrow${on ? " is-sel" : ""}" role="radio" aria-checked="${on}"${rovingTab(on, i === 0 && !modes.includes(/** @type {string} */ (st.mode)))} data-csmode="${esc(m)}">${xi(ic, "cs-mi")}<span class="cs-mt"><span class="iq-n">${esc(name)}</span>${desc ? `<span class="cs-md">${esc(desc)}</span>` : ""}</span>${CHECK}</div>`;
        }).join("")}</div><footer class="iq-f"><span>Used for your next new chat.</span></footer>`),
      model: () => `<header class="iq-h"><h2 id="cs-hh">New chat <span>model and thinking</span></h2></header>${agentLink}${models}${thinking}<footer class="iq-f"><span>Used for your next new chat.</span><button type="button" class="iq-back" data-cs-done>Done</button></footer>`,
    };
    const part = lists[/** @type {keyof typeof lists} */ (C.pop.part)] ? /** @type {keyof typeof lists} */ (C.pop.part) : "model";
    const html = lists[part]();
    // in place (js/redraw.js): a choice made, a catalog arriving, keep the row you're on
    redraw(pop, html);
    if (page) {
      pop.scrollTop = 0;
      const focus = pop.querySelector(page === "agent" ? '[data-cs-agent][aria-checked="true"]' : '[data-cs-page="agent"]');
      (/** @type {HTMLElement | null} */ (focus))?.focus({ preventScroll: true });
    }
    const a = C.pop.anchor;
    if (a && PHONE?.matches === false) {
      // on the chip's outer edge, opening to the side of it with more room, never past the screen
      pop.classList.remove("is-sheet");
      const r = a.getBoundingClientRect(), edge = space("--s-3"), gap = space("--s-2"); const w = Math.min(360, innerWidth - 2 * edge);
      const x = part === "model" || part === "agent" ? r.right - w + gap : r.left - gap;
      pop.style.width = `${w}px`; pop.style.left = `${Math.max(edge, Math.min(x, innerWidth - w - edge))}px`;
      const up = r.top - edge - gap, down = innerHeight - r.bottom - edge - gap;
      if (down > up) { pop.style.bottom = ""; pop.style.top = `${r.bottom + gap}px`; pop.style.maxHeight = `${Math.max(240, down)}px`; }
      else { pop.style.top = ""; pop.style.bottom = `${Math.max(edge, innerHeight - r.top + gap)}px`; pop.style.maxHeight = `${Math.max(240, up)}px`; }
    } else { pop.style.left = pop.style.top = pop.style.bottom = pop.style.width = pop.style.maxHeight = ""; pop.classList.add("is-sheet"); }
  }
  function closeSetup() { C.pop.open = false; const pop = /** @type {HTMLElement} */ (document.getElementById("cs-pop")); pop.hidden = true; C.pop.anchor?.setAttribute("aria-expanded", "false"); C.pop.anchor?.focus?.({ preventScroll: true }); }
  /** @param {string} k @param {string | null} v */
  const setPref = (k, v) => {
    if (k === "model" && v && offered(setup().agent).some((m) => m.id === v && m.unavailable)) return;
    C.prefs = { ...C.prefs, [k]: v || null };
    // another agent has its own models, efforts and modes: read them, and start from its defaults
    if (k === "agent") { C.prefs.model = null; C.prefs.effort = null; C.prefs.mode = null; ensureModels(C.prefs.agent); }
    if (k === "model") C.prefs.effort = null;
    // a new effort saves the model by its own id, never the alias it was pinned as
    if (k === "effort" && C.prefs.model) C.prefs.model = pinOf(C.models.get(setup().agent) || [], C.prefs.model).model;
    store.set(C.prefs);
  };

  /** @param {HTMLElement} anchor @param {string} part */
  function toggleSetup(anchor, part) { if (C.pop.open && C.pop.part === part) closeSetup(); else openSetup(anchor, part); }

  return { setup, effortsFor, ensureModels, refreshModels, openSetup, closeSetup, setPref, renderSetup, toggleSetup };
}
