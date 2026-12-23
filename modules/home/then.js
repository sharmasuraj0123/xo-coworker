// @ts-check

import { esc } from "../../core/platform/util.js";
import { clock } from "../../core/platform/time.js";
import { dial, ICON } from "../../core/ui/icons/names.js";

/** @import {HomeViewDeps, HomeViewNeed, ThenFields} from "./view-types.d.ts" */

/** @param {number} count */
function laterButton(count) {
  return `<button type="button" class="hm-quiet is-later" data-fid="bring" data-bring>${ICON.clock}`
    + `${count} later today <span>bring back</span></button>`;
}

/** @template {HomeViewNeed} N @param {N} need @param {Pick<HomeViewDeps<N>, ThenFields>} options */
function thenRow(need, { EFFORT, askTitle, PROJ, projectIcon }) {
  const risk = need.risk === "destructive" ? '<span class="risk r-destructive">Destructive</span>'
    : need.group === "stopped" ? '<span class="risk r-stopped">Stopped</span>' : "";
  const coordinator = need.t.asker ? " coordinator" : "";
  const verb = need.ask.replyOnly || need.ask.kind === "question" || Array.isArray(need.ask.options) ? "Answer" : "Review";
  const when = typeof need.waitSince === "number" && Number.isFinite(need.waitSince) ? clock(need.waitSince) : "";
  return `<li><button type="button" class="then-i r-${need.risk}" data-fid="then-${esc(need.key)}" data-decide="${esc(need.key)}">`
    + `<span class="ti-tile" aria-hidden="true">${projectIcon(need.t.project)}<i></i></span>`
    + `<span class="ti-n"><span class="ti-t">${askTitle(need)}</span>`
    + `<small><span>${esc(PROJ(need.t.project))}${coordinator}</span><span>${EFFORT[need.effort].label}</span>${risk}</small></span>`
    + `<span class="ti-when">${esc(when)}</span><span class="btn ti-go">${verb}</span></button></li>`;
}

/** @template {HomeViewNeed} N @param {ReturnType<HomeViewDeps<N>["homeParts"]>} parts @param {Pick<HomeViewDeps<N>, ThenFields>} options */
export function thenHtml(parts, options) {
  const later = parts.later.length ? laterButton(parts.later.length) : "";
  if (!parts.then.length) return later ? `<div class="then-foot solo">${later}</div>` : "";
  const rows = parts.then.map((need) => thenRow(need, options)).join("");
  const more = parts.more.length
    ? `<button type="button" class="hm-quiet" data-fid="more" data-open-all>+${parts.more.length} more</button>` : "";
  const glances = parts.glances.length >= 2
    ? `<button type="button" class="hm-quiet is-glance" data-fid="glances" data-glances>${dial("glance")}`
      + `Clear ${parts.glances.length} glances together</button>` : "";
  const foot = more || glances || later ? `<div class="then-foot">${more}${glances}${later}</div>` : "";
  return `<section class="then" aria-labelledby="then-h"><h2 class="hm-lbl" id="then-h">Then<span class="hm-n">${parts.then.length}</span>`
    + "</h2>"
    + `<ol>${rows}</ol>${foot}</section>`;
}
