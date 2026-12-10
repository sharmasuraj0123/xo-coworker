// @ts-check

import { esc } from "../../core/platform/util.js";
import { busyAttrs } from "../../core/platform/pending.js";
import { DAY_MS, formatDate, startOfDay } from "../../core/platform/time.js";
import { xi } from "../../core/ui/icons/icon.js";
import { lineOf, limitOf, SHELL_OPS, splitLine, UNITS } from "./command.js";
import { dateOf, dayAhead, isoLocal, NAME, opt, problemHtml, TIME, timeFrom, timeOf } from "./form.js";
import { cadenceWords, dayAt } from "./model.js";
import { tile } from "./views.js";

/** @import { CommandJobBody } from "../../core/platform/schedule-response-types" */

/** @import { Automation, CommandRepeat, CommandValues } from "./types" */

const HOUR = 3600, DAY = 86400, WEEK = 7 * DAY;
/** Five minutes, as the Space UI gave a new job. */
const LIMIT = 300;
const REPEATS = [["manual", "When you run it", "play"], ["once", "Once", "calendar"], ["day", "Every day", "repeat"],
  ["week", "Every week", "calendar"], ["hours", "Every few hours…", "timer"]];
const KEYS = [...REPEATS.map(([key]) => key), "keep"];
const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0];

/** How it repeats, from its interval; "keep" when it is one this form doesn't offer. @param {Automation} a @returns {CommandRepeat} */
function repeatOf(a) {
  if (a.every === null) return Number.isFinite(a.anchor) ? "once" : "manual";
  return a.every === DAY ? "day" : a.every === WEEK ? "week" : a.every % HOUR === 0 ? "hours" : "keep";
}

/** Its values; a new one runs daily at 9, up to 5 minutes. @param {Automation | null} a @param {number} now @returns {CommandValues} */
export function commandValuesOf(a, now) {
  const fallback = startOfDay(new Date(now + DAY_MS)) + 9 * HOUR * 1000;
  const when = a && Number.isFinite(a.next) ? a.next : a && Number.isFinite(a.anchor) ? a.anchor : fallback;
  const { limit, unit } = limitOf(a?.command?.timeout ?? LIMIT), repeat = a ? repeatOf(a) : "day";
  return { name: a?.name ?? "", line: a?.command ? lineOf(a.command.argv) : "", cwd: a?.command?.cwd ?? "", limit, unit, repeat,
    time: timeOf(when), date: dateOf(when), weekday: new Date(when).getDay(), hours: repeat === "hours" && a?.every ? a.every / HOUR : 6,
    on: a?.on ?? true };
}

/** A local time `days` after the day of `ms`. @param {number} ms @param {number} days @param {string} time */
function localAt(ms, days, time) {
  const d = new Date(ms), [h, m] = time.split(":").map(Number);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, h || 0, m || 0).getTime();
}

/** When a one-off runs. @param {CommandValues} v */
const onceAt = (v) => {
  const [y, mo, d] = v.date.split("-").map(Number);
  return localAt(new Date(y, (mo || 1) - 1, d || 1).getTime(), 0, v.time);
};

/** Its interval and where its grid starts, in this offset. @param {CommandValues} v @param {Automation | null} a @param {number} now */
function whenOf(v, a, now) {
  if (v.repeat === "keep" && a) return { every: a.every, first: a.job.first_run_at ?? null };
  if (v.repeat === "manual" || v.repeat === "keep") return { every: null, first: null };
  if (v.repeat === "once") return { every: null, first: isoLocal(onceAt(v)) };
  if (v.repeat === "week") return { every: WEEK, first: isoLocal(localAt(now, (v.weekday - new Date(now).getDay() + 7) % 7, v.time)) };
  return { every: v.repeat === "day" ? DAY : v.hours * HOUR, first: isoLocal(localAt(now, 0, v.time)) };
}

/** A name from the command, as XO Space allows names. @param {string} line */
const nameFrom = (line) => line.replace(/[^A-Za-z0-9 _.-]+/g, " ").replace(/\s+/g, " ").replace(/^[^A-Za-z0-9]+/, "").slice(0, 64).trim();

/** Why its command can't be sent, or "". @param {string} line */
function lineProblem(line) {
  const op = SHELL_OPS.find((o) => line.includes(o));
  if (op === "\n") return "Keep the command on one line: it runs one program.";
  if (op) return `It runs without a shell, so ${op} can't be used. Put the steps in a script and run that.`;
  const words = splitLine(line);
  if (!words) return "A quote in the command isn't closed.";
  if (words.some((w) => !w)) return "An empty quote can't be part of the command.";
  return words[0]?.startsWith("-") ? "Start with the program to run, not an option." : "";
}

/** Why the form can't be saved yet, or "". @param {CommandValues} v @param {Automation | null} a @param {number} now */
export function commandProblem(v, a, now) {
  const line = v.line.trim(), name = v.name.trim() || nameFrom(line);
  if (!line) return "Write the command to run.";
  const same = a?.command && line === lineOf(a.command.argv);
  const bad = same ? "" : lineProblem(line);
  if (bad) return bad;
  if (!NAME.test(name)) return "Name it with letters, numbers, spaces, dots, dashes or underscores, up to 64.";
  if (v.cwd.trim() && !v.cwd.trim().startsWith("/")) return "Give the working folder as a full path, starting with /.";
  if (!v.limit.trim() || !(Number(v.limit) > 0)) return "Give a time limit greater than zero.";
  if (v.repeat === "manual" || v.repeat === "keep") return "";
  if (!TIME.test(v.time)) return "Write the time as 24-hour, like 08:30.";
  if (v.repeat === "hours" && !(Number.isInteger(v.hours) && v.hours >= 1)) return "Give the hours as a whole number, 1 or more.";
  return v.repeat === "once" && onceAt(v) <= now ? "Choose a time that hasn't passed." : "";
}

/** The job to send; a command as read goes back as its words. @param {CommandValues} v @param {Automation | null} a @param {number} now */
export function commandBodyOf(v, a, now) {
  const line = v.line.trim(), cwd = v.cwd.trim(), was = a?.command ?? null, { every, first } = whenOf(v, a, now);
  const said = was && line === lineOf(was.argv) ? { argv: was.argv } : { command: line };
  const timeout = Math.round(Number(v.limit) * UNITS[v.unit] * 1000) / 1000;
  return { kind: /** @type {const} */ ("command"), name: v.name.trim() || nameFrom(line), description: a?.job.description ?? null,
    project_id: a?.projectId ?? null, command: { ...said, timeout, ...cwd ? { cwd } : {}, ...was?.env ? { env: was.env } : {} },
    every_seconds: every, first_run_at: first, enabled: v.on };
}

/** The form's values as typed. @param {ParentNode} form @param {CommandValues} was @returns {CommandValues} */
export function readCommand(form, was) {
  /** @param {string} name @param {string} fallback */
  const text = (name, fallback) => {
    const el = form.querySelector(`[name="${name}"]`);
    return el && "value" in el && typeof el.value === "string" ? el.value : fallback;
  };
  const repeat = text("repeat", was.repeat), unit = text("unit", was.unit), weekday = Number(text("weekday", String(was.weekday)));
  return { ...was, name: text("name", was.name), line: text("line", was.line), cwd: text("cwd", was.cwd), limit: text("limit", was.limit),
    unit: unit === "seconds" || unit === "minutes" || unit === "hours" ? unit : was.unit,
    repeat: KEYS.includes(repeat) ? /** @type {CommandRepeat} */ (repeat) : was.repeat,
    time: timeFrom(text("time", was.time)) || was.time, date: text("date", was.date) || was.date,
    weekday: WEEKDAYS.includes(weekday) ? weekday : was.weekday, hours: Number(text("hours", String(was.hours))) || was.hours };
}

/** When it runs, as one line: how often, then the day and the time it needs. @param {CommandValues} v @param {Automation | null} a */
function whenHtml(v, a) {
  const keep = v.repeat === "keep" && a ? opt("keep", cadenceWords(a), true, "repeat") : "";
  const repeat = `<xo-select name="repeat" class="au-chip" data-mark="check" aria-label="Repeat">${keep}` +
    `${REPEATS.map(([value, words, icon]) => opt(value, words, v.repeat === value, icon)).join("")}</xo-select>`;
  if (v.repeat === "manual" || v.repeat === "keep") return repeat;
  const day = v.repeat === "once"
    ? `<span>on</span><xo-date name="date" class="au-chip" value="${esc(v.date)}" min="${dayAhead(0)}" aria-label="Date"></xo-date>`
    : v.repeat === "week" ? `<span>on</span><xo-select name="weekday" class="au-chip" data-mark="check" aria-label="Day">` +
      `${WEEKDAYS.map((d) => opt(String(d), formatDate(dayAt(d), "fullWeekday"), v.weekday === d)).join("")}</xo-select>`
    : v.repeat === "hours" ? `<input name="hours" class="au-chip-in" inputmode="numeric" maxlength="2" value="${v.hours}"` +
      ` aria-label="Hours apart"><span>hours, from</span>` : "";
  return `${repeat}${day}${v.repeat === "hours" ? "" : "<span>at</span>"}<input name="time" class="au-chip-in" value="${esc(v.time)}"` +
    ` inputmode="numeric" maxlength="5" autocomplete="off" placeholder="08:30" aria-label="Time">`;
}

/** A command job's form. @param {CommandValues} v @param {Automation | null} a @param {string} problem @param {string} busy */
export function commandFormHtml(v, a, problem, busy) {
  const units = Object.keys(UNITS).map((u) => opt(u, u, v.unit === u)).join("");
  return `<form class="au-form au-view" data-key="cmd:${esc(a?.id ?? "new")}" data-au-form novalidate` +
    ` aria-label="${a ? `Edit ${esc(a.name)}` : "New command"}"><div class="au-bar">` +
    `<button type="button" class="au-back" data-au-act="cancel">Cancel</button>${a ? "" : `<b>New command</b>`}` +
    `<button type="submit" class="btn btn-pri"${busyAttrs(busy)}>${a ? "Save" : "Create"}</button></div>` +
    `<div class="au-hd">${tile("terminal")}<input name="name" class="au-name" value="${esc(v.name)}" placeholder="Name it"` +
    ` aria-label="Name" autocomplete="off"></div>` +
    `<label class="field"><span>Command</span><textarea name="line" class="au-code" rows="2" spellcheck="false" autocomplete="off"` +
    ` placeholder="npm audit">${esc(v.line)}</textarea></label>` +
    `<p class="au-note">The program and its arguments. It runs without a shell, so |, &amp;&amp;, ; and &gt; can't be used.</p>` +
    `<label class="field"><span>Working folder</span><input name="cwd" value="${esc(v.cwd)}" spellcheck="false" autocomplete="off"` +
    ` placeholder="XO Space's own folder"></label>` +
    `<div class="field"><span>When</span><div class="au-say">${whenHtml(v, a)}</div></div>` +
    `<div class="field"><span>Stop it after</span><div class="au-say"><input name="limit" class="au-chip-in" inputmode="decimal"` +
    ` maxlength="6" value="${esc(v.limit)}" aria-label="Time limit"><xo-select name="unit" class="au-chip" data-mark="check"` +
    ` aria-label="Unit">${units}</xo-select></div></div>` +
    `<ul class="au-kv"><li>${xi("play")}<span>Runs on its schedule</span><button type="button" class="switch" role="switch"` +
    ` aria-checked="${v.on}" aria-label="${v.on ? "On" : "Off"}" data-au-act="cmd-on"><span class="th-track" aria-hidden="true">` +
    `<span class="th-knob"></span></span></button></li></ul>` + problemHtml(problem) + `</form>`;
}
