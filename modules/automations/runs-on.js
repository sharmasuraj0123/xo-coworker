// @ts-check

import { esc } from "../../core/platform/util.js";
import { effortLabel, effortOptions, modelFor, modelWord, offeredModels, pinOf, rtMarkName, rtName } from "../../core/services/runtimes.js";

/** @import { RuntimeModel } from "../../core/platform/runtime-response-types" */

/** @typedef {string | null} Id @typedef {RuntimeModel[] | null} Models @typedef {(word: string) => string} Say */

/** @param {string} value @param {string} words @param {boolean} on @param {string} [attrs] */
const opt = (value, words, on, attrs = "") => `<option${attrs} value="${esc(value)}"${on ? " selected" : ""}>${esc(words)}</option>`;

/** A runtime, its mark beside its name. @param {string} r @param {boolean} on */
const rtOpt = (r, on) => opt(r, rtName(r), on, ` data-agm="${esc(rtMarkName(r))}"`);

/** The runtimes, the chosen one kept when it is gone. @param {string | null} rt @param {string[]} runtimes @param {string} [none] */
export const runtimeOpts = (rt, runtimes, none = "Default") => [...(none ? [opt("", none, !rt)] : []),
  ...runtimes.map((r) => rtOpt(r, rt === r)), ...(rt && !runtimes.includes(rt) ? [rtOpt(rt, true)] : [])].join("");

/** The runtime's own models; while they come, only what is chosen. @param {string | null} m @param {RuntimeModel[] | null} models */
export function modelOpts(m, models, none = "Default") {
  const list = offeredModels(models ?? []), on = modelFor(list, m)?.id;
  const known = list.map((x) => opt(x.id, x.name || x.id, x.id === on, x.description ? ` data-desc="${esc(x.description)}"` : ""));
  return [opt("", none, !m), ...(m && !on ? [opt(m, modelWord(m), true)] : []), ...known].join("");
}

/** The model's efforts, the chosen one kept; "" if none. @param {Id} e @param {Id} m @param {Models} models @param {Say} [say] */
export function effortOpts(e, m, models, none = "Default", say = (w) => w) {
  const list = models ?? [], pin = pinOf(list, m);
  e ||= pin.implied;
  const options = effortOptions(m ? modelFor(list, m) : list.find((x) => x.is_default));
  if (models && !options.length && !e) return "";
  const kept = e && !options.some((o) => o.id === e) ? [opt(e, say(effortLabel(list, m, e)), true)] : [];
  return [opt("", none, !e), ...kept, ...options.map((o) => opt(o.id, say(o.label), o.id === e,
    o.description ? ` data-desc="${esc(o.description)}"` : ""))].join("");
}
