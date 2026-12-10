// @ts-check

import assert from "node:assert/strict";
import { automationsOf } from "../model.js";
import { endOf, listHtml, offHtml } from "../views.js";
import { commandJob, job } from "./fakes.mjs";

const result = (/** @type {Record<string, unknown>} */ over) => ({ started_at: "2026-11-26T16:00:00Z", finished_at: "2026-11-26T16:00:04Z",
  trigger: "schedule", status: "ok", returncode: 0, duration_seconds: 4.2, output_tail: "", ...over });
const [backup, audit, agent, off] = automationsOf(/** @type {never} */ ([
  commandJob({ project_id: "alpha", last_result: result({}) }),
  commandJob({ id: "c2", name: "npm audit", command: { argv: ["npm", "audit"], timeout: 60 }, every_seconds: 3600,
    last_result: result({ status: "failed", returncode: 1 }) }),
  job(),
  commandJob({ id: "c3", enabled: false, next_run: null }),
]));
const s = { menu: null, confirm: null, selected: null, deleting: new Map(), turning: new Map(), projectName: () => "Alpha",
  idName: (/** @type {string} */ id) => id === "alpha" ? "Alpha" : id };

/** @param {import("../types").Automation} a */
const row = (a, over = {}) => listHtml([a], { ...s, ...over }, () => "16:00");

const one = row(backup);
assert.match(one, /<span class="au-tile" data-au-k="terminal"/, "a command row has the terminal's tile");
assert.match(one, /<small><i class="au-kind"><svg[^>]*>.*?<\/svg>Command<\/i><span>tar -czf \/tmp\/backup.tgz data<\/span><span>Every day<\/span><span>Alpha<\/span><\/small>/,
  "then its Command chip, its command, how often and its project");
assert.match(one, /<span class="au-r is-ok">.*Done · 4 s<\/span>/, "its last run, with how long it took");
assert.match(row(audit), /<span class="au-r is-err">.*Failed · exit 1<\/span>/, "a failed run, with its exit code");
assert.match(row(audit), /<span>npm audit<\/span><span>Every hour<\/span><\/small>/, "no project when it was made for none");
assert.equal(endOf(/** @type {never} */ ({ ...backup.last, status: "failed", exit: null }))[2], "Failed", "no exit code, none said");

const agentRow = row(agent);
assert.doesNotMatch(agentRow, /au-kind|terminal/, "an agent row is as it was");
assert.match(agentRow, /<small><span>Every day<\/span><span>Alpha<\/span><\/small>/);
assert.match(agentRow, /<span class="au-r">Not run yet<\/span>/);

const menu = row(backup, { menu: "c1" });
assert.deepEqual([...menu.matchAll(/data-au-act="(\w+)" data-au-id="c1"/g)].map((m) => m[1]).filter((a) => a !== "open" && a !== "menu"),
  ["run", "toggle", "edit", "runs", "delete"], "its menu: Run now, Pause, Edit, Past runs and Delete; nothing to duplicate");
assert.match(row(agent, { menu: "j1" }), /data-au-act="duplicate"/, "an agent's still duplicates");

const offRow = offHtml([off], s);
assert.match(offRow, /<span>Turned off<\/span><\/small>.*role="switch" aria-checked="false"/, "one that's off says so, with its switch");
console.log("command-row: ok");
