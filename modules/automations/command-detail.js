// @ts-check

import { esc } from "../../core/platform/util.js";
import { busyAttrs } from "../../core/platform/pending.js";
import { xi } from "../../core/ui/icons/icon.js";
import { durationWords, lineOf } from "./command.js";
import { alarmHtml, barHtml, kv, nextHtml, runWhen } from "./detail.js";
import { confirmHtml, tile } from "./views.js";

/** @import { Automation, DetailState, RunRow } from "./types" */

/** A command's run: a class, an icon and the words, with its exit code when it failed with one. @param {RunRow} run */
const runLook = (run) => run.status === "failed"
  ? ["is-err", "x-circle", run.exit !== null && run.exit !== 0 ? `Failed · exit ${run.exit}` : "Failed"]
  : run.status === "skipped" ? ["", "run-skipped", "Skipped"] : ["is-ok", "check-circle", "Done"];

/** What a run says under its result. @param {RunRow} run */
const runLine = (run) => run.status === "ok" ? run.manual ? "Run by hand" : "" : run.reason;

/** @param {RunRow} run @param {boolean} open */
function runHtml(run, open) {
  const [cls, icon, words] = runLook(run), line = runLine(run), took = run.seconds === null ? "" : ` · ${durationWords(run.seconds)}`;
  const inner = `${xi(icon)}<span><b>${esc(words)}</b>${line ? `<small>${esc(line)}</small>` : ""}</span>` +
    `<time>${esc(runWhen(run.at) + took)}</time>`;
  const out = run.output.trimEnd();
  if (!out) return `<li class="${cls}"><span class="au-run">${inner}</span></li>`;
  return `<li class="${cls}"><button type="button" class="au-run" data-au-act="output" data-au-key="${esc(run.key)}"` +
    ` aria-expanded="${open}">${inner}</button>${open ? `<pre class="au-out" tabindex="0" aria-label="Output">${esc(out)}</pre>` : ""}` +
    `</li>`;
}

/** Its runs, newest first; the newest one's output shows until another is picked. @param {DetailState} s */
function runsHtml(s) {
  if (s.runsFailed) return `<p class="au-none">Couldn't read its past runs.</p>`;
  if (!s.runs) return `<p class="au-none">Reading its past runs…</p>`;
  if (!s.runs.length) return `<p class="au-none">It hasn't run yet.</p>`;
  const open = s.out === undefined || s.out === null ? s.runs[0].key : s.out;
  return `<ul class="au-runs">${s.runs.map((run) => runHtml(run, run.key === open)).join("")}</ul>`;
}

/** Run now, Edit and Delete. @param {Automation} a */
function actsHtml(a) {
  const id = esc(a.id);
  return `<div class="au-acts"><button type="button" class="btn" data-au-act="run" data-au-id="${id}"` +
    `${a.running ? ' aria-disabled="true"' : ""}${busyAttrs(`au-run:${a.id}`)}>${xi("play")}` +
    `${a.running ? "Running…" : "Run now"}</button>` +
    `<button type="button" class="btn" data-au-act="edit" data-au-id="${id}">${xi("edit")}Edit</button>` +
    `<button type="button" class="btn" data-au-act="delete" data-au-id="${id}">${xi("delete")}Delete</button></div>`;
}

/** Its command, where it runs, how long it may take, and its project when it has one. @param {Automation} a @param {DetailState} s */
function commandHtml(a, s) {
  const c = a.command;
  if (!c) return "";
  return `<section class="au-sec"><h3>Command</h3><pre class="au-cmd">${esc(lineOf(c.argv))}</pre>` +
    `<ul class="au-kv">${kv("folder", "Working folder", c.cwd || "XO Space's own folder")}` +
    `${kv("timer", "Stops after", durationWords(c.timeout))}${s.projectName ? kv("project", "Project", s.projectName) : ""}</ul></section>`;
}

/** One command job: when it runs, its command, and its runs with what they printed. @param {Automation} a @param {DetailState} s */
export function commandDetailHtml(a, s) {
  return `<article class="au-det au-view" data-key="detail:${esc(a.id)}" aria-labelledby="au-det-h">${barHtml(a, s)}` +
    `<div class="au-hd">${tile(a.icon)}<h2 id="au-det-h" tabindex="-1">${esc(a.name)}</h2></div>` +
    alarmHtml(a) + nextHtml(a) + actsHtml(a) +
    (s.confirm ? confirmHtml(a) : "") +
    (a.on ? "" : `<p class="au-off">${xi("pause")}${esc(a.offReason)}</p>`) +
    (a.about ? `<p class="au-prompt">${esc(a.about)}</p>` : "") +
    commandHtml(a, s) +
    `<section class="au-sec"><h3>Runs</h3>${runsHtml(s)}</section></article>`;
}
