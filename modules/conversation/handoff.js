// @ts-check

import { clock } from "../../core/platform/time.js";
import { esc } from "../../core/platform/util.js";
import { rtName, rtMark, modelWord } from "../../core/services/runtimes.js";
import { ICON } from "../../core/ui/icons/names.js";

/** @import { Setup, Strong, SetupChange, Hand, Back } from "./handoff-types.d.ts" */

const SETUP = /^The (project coordinator|workspace coordinator|coordinator) set (.+?)\.?$/;
const SEP = `<span class="ho-sep" aria-hidden="true">·</span>`;
const ARROW = `<span class="ho-arrow" aria-hidden="true">${ICON.arrow}</span>`;

/** What a coordinator's change_thread_setup line set, or null for any other line. @param {string | null | undefined} text */
export function setupOf(text) {
  const m = SETUP.exec(String(text || "").trim());
  if (!m) return null;
  /** @type {SetupChange} */
  const out = { by: m[1] };
  for (const part of m[2].split(" and ")) {
    const x = /^(the model|effort) to (\S.*)$/.exec(part.trim());
    if (!x) return null;
    if (x[1] === "effort") out.effort = x[2];
    else out.model = x[2];
  }
  return out;
}

/** An effort as the CLI's id ("xhigh"): a handoff names no catalog to read its label from. @param {string | null | undefined} e */
const effortWord = (e) => e || "";
/** @param {string} text @param {boolean} strong */
const bold = (text, strong) => (strong ? `<b>${esc(text)}</b>` : esc(text));

/** One side of a handoff, only what is known. @param {Setup} s @param {boolean} was @param {Strong} strong */
function chipHtml(s, was, strong) {
  const bits = [
    s.agent ? `<b>${esc(rtName(s.agent))}</b>` : "",
    s.model ? bold(modelWord(s.model), strong === "model") : "",
    s.effort ? bold(effortWord(s.effort), strong === "effort") : "",
  ].filter(Boolean);
  const mark = s.agent ? rtMark(s.agent) || "" : "";
  return `<span class="ho-chip${was ? " is-was" : ""}">${mark}${bits.join(SEP)}</span>`;
}

/** @param {Setup} s */
const setupWords = (s) => [s.agent ? rtName(s.agent) : "", s.model ? modelWord(s.model) : "", effortWord(s.effort)]
  .filter(Boolean).join(", ");

/** The old setup faded, an arrow, the new one, and a line in words. @param {Hand} h */
export function handoffHtml({ from = null, to, words, at, after = "", strong = null }) {
  const before = from ? setupWords(from) : "", next = setupWords(to);
  const label = before && next ? `From ${before} to ${next}` : before ? `From ${before}` : next ? `Now ${next}` : "Thread handoff";
  const pair = [from && before ? chipHtml(from, true, null) : "", next ? chipHtml(to, false, strong) : ""].filter(Boolean).join(ARROW);
  return `<div class="ho-card" role="group" aria-label="${esc(label)}">${pair ? `<span class="ho-pair">${pair}</span>` : ""}` +
    `<p class="ho-words"><span class="ho-t">${words}</span>${after}<time>${esc(clock(at))}</time></p></div>`;
}

/** A coordinator's change of model or thinking. @param {SetupChange} set @param {string | null} agent @param {number} at */
export function setupHtml(set, agent, at) {
  const model = set.model ? `the model to ${modelWord(set.model)}` : "";
  const effort = set.effort ? `thinking to ${effortWord(set.effort)}` : "";
  const strong = set.effort && !set.model ? "effort" : set.model && !set.effort ? "model" : null;
  const words = `The ${esc(set.by)} set ${esc([model, effort].filter(Boolean).join(" and "))}. Same session, from its next turn.`;
  return handoffHtml({ to: { agent, model: set.model, effort: set.effort }, words, at, strong });
}

/** A thread handing its result back, in words: to whom, with the receiver's mark, then the result's title. @param {Back} b */
export function handBackHtml({ to, toWho, title = null, file = null, path = null, at }) {
  const z = to ? rtMark(to) || "" : "";
  const tip = path ? ` title="${esc(path)}"` : "";
  const name = title && file ? `<button type="button" class="rt-go" data-made-file="${esc(file)}"${tip}>${esc(title)}</button>`
    : esc(title || "");
  return `<div class="ev ev-sys ev-handback"><span class="ev-ic">${ICON.arrow}</span>` +
    `<span class="ev-t">This thread handed its result back to the ${z ? `${z} ` : ""}${esc(toWho)}${title ? ` · ${name}` : ""}</span>` +
    `<time>${esc(clock(at))}</time></div>`;
}
