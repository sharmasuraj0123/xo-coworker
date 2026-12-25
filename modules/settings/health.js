// @ts-check

import { doctorApi, MOVE_ASIDE } from "../../core/platform/doctor-response.js";
import { requireHtml } from "../../core/platform/dom.js";
import { ApiError } from "../../core/platform/http.js";
import { clockWords } from "../../core/platform/time.js";
import { esc } from "../../core/platform/util.js";
import { plural } from "../../core/platform/words.js";
import { xi } from "../../core/ui/icons/icon.js";
import { ICON } from "../../core/ui/icons/names.js";
import { redraw } from "../../core/ui/redraw.js";

/** @import { ModuleContext } from "../../core/kernel/types.d.ts" */

/** @import { DoctorCheck, DoctorFinding, DoctorLevel, DoctorReport } from "../../core/platform/doctor-response.js" */

/** @type {Record<string, string>} */
const NAMES = {
  roots: "Folders", disk: "Disk", read: "Saved files", content: "Saved data", history: "Timelines",
  perms: "Private files", space: "Space identity", projects: "Project IDs", runtime: "Old runtime files",
  tmp: "Temporary files", layout: "Old file locations", legacy: "Old project files", watcher: "Activity collection",
  components: "Background tasks", connections: "Connectors", github: "GitHub", scheduler: "Automations",
  usage: "Usage", relay: "Sharing", growth: "Growing files",
};

/** @type {Record<DoctorLevel | "", [string, string, string]>} */
const MARKS = {
  "": ["dim", "state-idle", "Not checked"],
  OK: ["ok", "check-circle", "Fine"],
  WARN: ["warn", "warning", "To look at"],
  FAIL: ["bad", "x-circle", "Failing"],
  ERROR: ["bad", "x-circle", "Couldn’t run"],
};

/** The checks that need a look, in this order; the fine ones fold away below them. */
const NEEDS_LOOK = ["FAIL", "WARN", "ERROR"];

/** @param {DoctorLevel | ""} level */
function mark(level) {
  const [tone, icon, label] = MARKS[level];
  return `<span class="set-mark is-${tone}" role="img" aria-label="${label}">${xi(icon)}</span>`;
}

/** @param {string} key @param {DoctorLevel | ""} level @param {string} title @param {string} text @param {string} [action] */
const row = (key, level, title, text, action = "") => `<div class="set-row set-check" data-key="${esc(key)}">${mark(level)}
  <div class="set-l"><b>${esc(title)}</b><span>${esc(text)}</span></div>${action ? `<div class="set-fa">${action}</div>` : ""}</div>`;

/** @param {DoctorFinding} finding */
const headline = (finding) => finding.title || finding.observed;

/** @param {DoctorCheck} check */
function describe(check) {
  if (check.error) return `This check couldn’t run: ${check.error}`;
  const open = check.findings.filter((finding) => finding.level !== "OK");
  if (open.length === 0) return "No problems found.";
  return open.length === 1 ? headline(open[0]) : `${headline(open[0])} · ${open.length - 1} more`;
}

/** @param {DoctorFinding} finding */
const movable = (finding) => finding.action?.kind === MOVE_ASIDE;

/** @param {unknown} error @param {string} fallback */
const messageOf = (error, fallback) => (error instanceof ApiError && error.message) || fallback;

/** Health checks, run on request: one row per check. @param {HTMLElement} root @param {Pick<ModuleContext, "listen" | "signal">} scope */
export function mountHealth(root, scope) {
  const { signal } = scope;
  /** @type {DoctorReport | null} */
  let report = null;
  let checking = false, error = "", note = "";
  /** @type {string | null} */
  let moving = null;

  function summary() {
    if (checking) return ["Checking…", "Folders, runtimes, disk and leftovers from old runs."];
    if (!report) return ["Not checked yet", "Folders, runtimes, disk and leftovers from old runs."];
    const fine = report.checks.filter((check) => check.level === "OK").length, total = report.checks.length;
    const partly = report.coverage?.complete === false ? " · not everything could be checked" : "";
    return [fine === total ? `All ${total} fine` : `${fine} of ${total} fine, ${total - fine} to look at`,
      `Checked ${clockWords(report.checked_at)}${partly}`];
  }

  function draw() {
    const busy = checking || moving !== null;
    const [title, text] = summary();
    const run = `<button type="button" class="btn" data-health="run" aria-busy="${checking}" aria-disabled="${busy}">`
      + `${xi("play")}Run checks</button>`;
    const checks = report?.checks ?? [];
    /** @param {DoctorCheck} check */
    const rowsOf = (check) => [
      row(`check:${check.id}`, check.level, NAMES[check.id] ?? check.id, describe(check)),
      ...check.findings.filter(movable).map((finding) => row(`leftover:${finding.subject}`, finding.level, headline(finding),
        finding.consequence || finding.observed,
        `<button type="button" class="btn" data-move="${esc(finding.subject)}" aria-busy="${moving === finding.subject}"
          aria-disabled="${busy}">${xi("archive")}Move aside</button>`)),
    ].join("");
    const look = NEEDS_LOOK.flatMap((level) => checks.filter((check) => check.level === level)).map(rowsOf).join("");
    const fine = checks.filter((check) => check.level === "OK");
    const open = root.querySelector('[data-key="fine"]')?.hasAttribute("open") ? " open" : "";
    const folded = `${fine.length}${look ? " more" : ""} ${plural(fine.length, "check is", "checks are")} fine`;
    const fold = fine.length === 0 ? "" : `<details class="set-fold" data-key="fine"${open}>
      <summary class="set-row set-check">${mark("OK")}<div class="set-l"><b>${folded}</b></div>
        <span class="set-chev">${ICON.chevron}</span></summary>${fine.map(rowsOf).join("")}</details>`;
    const footer = note || (checks.some((check) => check.findings.some(movable))
      ? "Move aside puts the files in a dated folder instead of deleting them." : "");
    redraw(root, `<h3>Health checks</h3>
      ${row("summary", checking || !report ? "" : report.level, title, text, run)}${look}${fold}
      ${error ? `<div class="set-err" role="alert">${esc(error)}</div>` : ""}
      <p class="set-note" role="status">${esc(footer)}</p>`);
  }

  async function runChecks() {
    if (checking || moving !== null) return;
    checking = true;
    error = "";
    draw();
    try {
      report = await doctorApi.report(signal);
    } catch (failure) {
      if (signal.aborted) return;
      error = messageOf(failure, "Couldn’t run the checks.");
    } finally {
      checking = false;
    }
    draw();
  }

  /** @param {string} key */
  async function moveAside(key) {
    if (checking || moving !== null) return;
    moving = key;
    error = note = "";
    draw();
    try {
      note = `Moved to ${(await doctorApi.moveAside(key, signal)).to}.`;
    } catch (failure) {
      if (signal.aborted) return;
      error = messageOf(failure, "Couldn’t move the folder aside.");
    } finally {
      moving = null;
    }
    draw();
    // the moved folder's row goes with the next check, and its button with it
    if (!error) {
      requireHtml('[data-health="run"]', "button", root).focus();
      void runChecks();
    }
  }

  scope.listen(root, "click", (event) => {
    const button = event.target instanceof Element ? event.target.closest("button") : null;
    if (!button || button.getAttribute("aria-disabled") === "true") return;
    if (button.matches('[data-health="run"]')) { note = ""; void runChecks(); }
    const key = button.getAttribute("data-move");
    if (key !== null) void moveAside(key);
  });
  draw();
  return { dispose: () => root.replaceChildren() };
}
