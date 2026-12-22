// @ts-check

import { NO_TARGET, parseTarget } from "../../core/services/world/conversation.js";

/** @import { TargetProject } from "../../core/services/world/conversation.js" */

/** @param {string} view @param {string} text @param {readonly TargetProject[]} projects */
export function aimOf(view, text, projects) {
  if (view === "ws") return NO_TARGET; // XO itself passes a Workspace message to every project it tags
  return parseTarget(text, projects);
}
