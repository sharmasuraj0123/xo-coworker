// @ts-check

// "Stopping the thread and saving its work…" gets its own row above the buttons, never squeezed beside them.
import assert from "node:assert/strict";
import { rules, decls } from "./lib/cascade.mjs";

const all = rules(new URL("./lib/cascade.mjs", import.meta.url));
/** @param {string} sel */
const props = (sel) => Object.fromEntries(all.filter((r) => r.sel === sel && !r.at.length).flatMap((r) => decls(r.d)).map((x) => [x.p, x.v]));

const acts = props(".iq-mv-acts"), status = props(".iq-mv-acts .iq-rl");
assert.equal(acts["flex-wrap"], "wrap", "the actions row wraps, so the status can take a line of its own");
assert.match(status.flex || "", /^1 0 100%$/, "the status spans the full width, above Cancel and Continue");
console.log("intel-move-status: ok");
