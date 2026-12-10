// @ts-check

// Project settings › Project: reads the removal check, the folder and who else has access; clears worktrees, then removes the project.

import { createScope } from "../../core/kernel/scope.js";
import { chatActivityApi } from "../../core/platform/api.js";
import { COPY_REFUSED, copyText } from "../../core/platform/clipboard.js";
import { projectSharingApi as api } from "../../core/platform/project-sharing-response.js";
import { said } from "./project-sharing.js";
import { othersOf, sharedEntry } from "./project-sharing-view.js";
import { canRemove, removalHtml } from "./project-removal-view.js";

/** @import { RemovalView } from "./project-settings-types.js" */

/** @typedef {ReturnType<typeof createScope>} Scope */

/** @param {string} project @returns {RemovalView} */
const blank = (project) => ({ project, removal: null, error: "", path: null, others: null, typed: "", busy: "", note: "", failed: "" });

/** @param {Scope} scope @param {HTMLElement} root @param {() => void} changed @param {(project: string) => void} removed */
export function createProjectRemoval(scope, root, changed, removed) {
  /** @type {string | null} */ let project = null;
  let run = createScope(), v = blank(""), name = "";

  function stop() { run.dispose(); run = createScope(); project = null; v = blank(""); }
  scope.effect(() => () => run.dispose());

  /** The removal check, and what About shows; the folder and other Spaces only when their reads answer. */
  async function load() {
    if (!project) return;
    const id = project, { signal } = run;
    const [removal, commits, status] = await Promise.allSettled([api.removal(id, signal), api.commits(id, signal), api.status(signal)]);
    if (signal.aborted) return;
    v.removal = removal.status === "fulfilled" ? removal.value : null;
    v.error = removal.status === "fulfilled" ? "" : said(removal.reason);
    if (commits.status === "fulfilled") v.path = commits.value.path;
    const found = status.status === "fulfilled" ? sharedEntry(status.value, id) : null;
    v.others = found?.entry.shared ? othersOf(found.entry) : null;
    changed();
  }

  /** One write at a time. @param {string} busy @param {(signal: AbortSignal) => Promise<string>} write */
  async function writing(busy, write) {
    if (!project || v.busy) return false;
    const { signal } = run;
    v.busy = busy; v.note = ""; v.failed = ""; changed();
    try {
      v.note = await write(signal);
      return true;
    } catch (error) {
      if (!signal.aborted) v.failed = said(error);
      return false;
    } finally {
      if (!signal.aborted) { v.busy = ""; changed(); }
    }
  }

  /** @param {string} key chat/thread of a worktree that holds nothing to lose */
  async function removeWorktree(key) {
    const [chat, thread] = key.split("/");
    if (!chat || !thread) return;
    await writing(`wt:${key}`, async (signal) => {
      await chatActivityApi.removeWorktree(chat, thread, null, signal);
      return "Removed that worktree.";
    });
    await load();
  }

  async function remove() {
    const id = project, typed = v.typed.trim();
    if (!id || !canRemove(v)) return;
    const ok = await writing("remove", async (signal) => {
      await api.remove(id, typed, signal);
      return "";
    });
    if (ok) removed(id);
    else void load();
  }

  async function copyPath() {
    if (!v.path) return;
    const copied = await copyText(v.path);
    if (run.signal.aborted) return;
    v.note = copied ? "Copied the folder's path." : COPY_REFUSED;
    changed();
  }

  scope.listen(root, "click", (event) => {
    const button = project && event.target instanceof Element ? event.target.closest("[data-psr]") : null;
    if (!button || button.getAttribute("aria-disabled") === "true") return;
    const act = button.getAttribute("data-psr");
    if (act === "recheck") void writing("check", async () => { await load(); return ""; });
    else if (act === "worktree") void removeWorktree(button.getAttribute("data-key") ?? "");
    else if (act === "remove") void remove();
    else if (act === "copy") void copyPath();
  });
  scope.listen(root, "input", (event) => {
    if (!project || !(event.target instanceof HTMLInputElement) || event.target.id !== "psr-name") return;
    const was = canRemove(v);
    v.typed = event.target.value;
    if (canRemove(v) !== was) changed();
  });

  return {
    /** @param {string} next @param {string} label */
    open(next, label) { stop(); project = next; name = label; v = blank(next); void load(); },
    stop,
    html: () => (project ? removalHtml(v, name) : ""),
  };
}
