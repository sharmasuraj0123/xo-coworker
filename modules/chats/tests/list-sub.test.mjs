// @ts-check

// A chat's line under its title in the panel always starts with what it runs on: its model, else its agent.

import assert from "node:assert/strict";
import { chatGroups } from "../list.js";

/** @typedef {import("../types").Session} Session */

/** @param {Session} s */
const line = (s) => [s.model === "a" ? "Opus 5.5" : "", s.effort || ""].filter(Boolean).join(" · ");
const no = () => false;
const named = { opencode: "OpenCode", claude_code: "Claude" };

/** @param {object[]} rows */
const subs = (rows) => chatGroups("", {
  rows: /** @type {Session[]} */ (rows), waiting: no, inTurn: no, heldOf: () => null, heldShort: () => "", rowLine: line,
  titleFor: () => "", world: { act: {} }, rowTime: () => "", agentName: (a) => named[a === "opencode" ? a : "claude_code"],
})[0].rows.map((r) => r.sub);

assert.deepEqual(subs([
  { id: "1", agent: "claude_code", model: "a", effort: "medium" },
  { id: "2", agent: "opencode", effort: "Low" },
  { id: "3", agent: "claude_code" },
]), ["Opus 5.5 · medium", "OpenCode · Low", "Claude"],
"a chat on its agent's default model names the agent, so no line starts with a bare effort");
