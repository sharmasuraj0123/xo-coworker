// @ts-check

import assert from "node:assert/strict";
import { durationWords, lineOf, splitLine } from "../command.js";
import { commandBodyOf, commandProblem, commandValuesOf } from "../command-form.js";
import { automationsOf } from "../model.js";
import { commandJob } from "./fakes.mjs";

const now = new Date(2026, 10, 26, 8, 0).getTime();
const blank = commandValuesOf(null, now);
/** @param {Partial<typeof blank>} over */
const typed = (over) => ({ ...blank, ...over });

const made = (/** @type {Record<string, unknown>} */ over = {}) => automationsOf(/** @type {never} */ ([commandJob(over)]))[0];

assert.deepEqual([blank.repeat, blank.time, blank.limit, blank.unit, blank.on], ["day", "09:00", "5", "minutes", true],
  "a new one runs every day at 9, stops after five minutes, and is on");

assert.deepEqual(splitLine(`git commit -m "two words" 'and more'`), ["git", "commit", "-m", "two words", "and more"],
  "a line splits as XO Space splits it, quotes kept together");
assert.equal(splitLine(`echo "open`), null);
for (const argv of [["npm", "audit"], ["echo", "two words", "it's"], ["printf", "a|b"]]) {
  assert.deepEqual(splitLine(lineOf(argv)), argv, `${argv.join(" ")} comes back as the same words`);
}

const problem = (/** @type {Partial<typeof blank>} */ over, a = /** @type {ReturnType<typeof made> | null} */ (null)) =>
  commandProblem(typed(over), a, now);
assert.equal(problem({}), "Write the command to run.");
assert.equal(problem({ line: "npm audit && npm test" }), "It runs without a shell, so && can't be used. Put the steps in a script and run that.");
assert.equal(problem({ line: "ls > out.txt" }), "It runs without a shell, so > can't be used. Put the steps in a script and run that.");
assert.equal(problem({ line: "echo $(date)" }), "It runs without a shell, so $( can't be used. Put the steps in a script and run that.");
assert.equal(problem({ line: "npm audit\nnpm test" }), "Keep the command on one line: it runs one program.");
assert.equal(problem({ line: `echo "open` }), "A quote in the command isn't closed.");
assert.equal(problem({ line: `echo ""` }), "An empty quote can't be part of the command.");
assert.equal(problem({ line: "--version" }), "Start with the program to run, not an option.");
assert.equal(problem({ line: "npm audit", name: "Audit; nightly" }), "Name it with letters, numbers, spaces, dots, dashes or underscores, up to 64.");
assert.equal(problem({ line: "npm audit", cwd: "projects/app" }), "Give the working folder as a full path, starting with /.");
assert.equal(problem({ line: "npm audit", limit: "0" }), "Give a time limit greater than zero.");
assert.equal(problem({ line: "npm audit", time: "25:00" }), "Write the time as 24-hour, like 08:30.");
assert.equal(problem({ line: "npm audit", repeat: "hours", hours: 0 }), "Give the hours as a whole number, 1 or more.");
assert.equal(problem({ line: "npm audit", repeat: "once", date: "2026-11-25" }), "Choose a time that hasn't passed.");
assert.equal(problem({ line: "npm audit", repeat: "manual", time: "nope" }), "", "one run by hand needs no time");
assert.equal(problem({ line: "npm audit" }), "", "a name comes from the command when none is given");
const quoted = made({ command: { argv: ["printf", "a|b"], timeout: 60 } });
assert.equal(problem({ line: "printf 'a|b'" }, quoted), "", "a command kept as it was read goes back as its words, so a quoted | stays");

const fresh = commandBodyOf(typed({ line: " npm audit ", cwd: "/srv/app " }), null, now);
assert.deepEqual({ ...fresh, first_run_at: null }, { kind: "command", name: "npm audit", description: null, project_id: null,
  command: { command: "npm audit", timeout: 300, cwd: "/srv/app" }, every_seconds: 86400, first_run_at: null, enabled: true },
"a new one sends its line for XO Space to split, its folder and its limit in seconds");
assert.match(String(fresh.first_run_at), /^2026-11-26T09:00:00[+-]\d\d:\d\d$/, "from 9 today, in this browser's offset");
assert.deepEqual([commandBodyOf(typed({ line: "x", repeat: "manual" }), null, now).every_seconds,
  commandBodyOf(typed({ line: "x", repeat: "manual" }), null, now).first_run_at], [null, null], "by hand: no interval, no time");
const hourly = commandBodyOf(typed({ line: "x", repeat: "hours", hours: 6, limit: "90", unit: "seconds" }), null, now);
assert.deepEqual([hourly.every_seconds, hourly.command.timeout], [21600, 90]);
const weekly = commandBodyOf(typed({ line: "x", repeat: "week", weekday: 1, time: "07:30" }), null, now);
assert.deepEqual([weekly.every_seconds, String(weekly.first_run_at).slice(0, 16)], [604800, "2026-11-30T07:30"], "from the next Monday");

const kept = made({ description: "Nightly", project_id: "alpha", command: { argv: ["tar", "-czf", "/tmp/b.tgz", "data"], timeout: 120,
  cwd: "/srv", env: { MODE: "fast" } }, every_seconds: 1800 });
const edited = commandValuesOf(kept, now);
assert.deepEqual([edited.line, edited.limit, edited.unit, edited.repeat, edited.cwd], ["tar -czf /tmp/b.tgz data", "2", "minutes", "keep", "/srv"],
  "an edit starts from what it has; an interval the form doesn't offer is kept as it is");
const back = commandBodyOf({ ...edited, name: "Back up nightly" }, kept, now);
assert.deepEqual(back, { kind: "command", name: "Back up nightly", description: "Nightly", project_id: "alpha",
  command: { argv: ["tar", "-czf", "/tmp/b.tgz", "data"], timeout: 120, cwd: "/srv", env: { MODE: "fast" } }, every_seconds: 1800,
  first_run_at: "2026-11-20T16:00:00+00:00", enabled: true }, "what the form doesn't show goes back unchanged");

assert.deepEqual([durationWords(0.3), durationWords(4.2), durationWords(125), durationWords(3900)], ["<1 s", "4 s", "2 min", "1 h 5 min"]);
console.log("command-form: ok");
