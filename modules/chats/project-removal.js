// @ts-check

// Project settings › Project: reads the folder and the repository, and removes the project once its name is typed.

import { createScope } from "../../core/kernel/scope.js";
import { COPY_REFUSED, copyText } from "../../core/platform/clipboard.js";
import { ApiError } from "../../core/platform/http.js";
import { projectSharingApi as api } from "../../core/platform/project-sharing-response.js";
import { said } from "./project-sharing.js";
import { sharedEntry } from "./project-sharing-view.js";
import { canRemove, removalHtml } from "./project-removal-view.js";

/** @import { RemovalView } from "./project-settings-types.js" */

/** @typedef {ReturnType<typeof createScope>} Scope */

/** @param {string} project @returns {RemovalView} */
const blank = (project) => ({ project, path: null, repo: null, typed: "", busy: "", note: "", failed: "" });

/** No answer came back: the server finishes a delete it has begun, so whether the project is gone isn't known here. */
const UNANSWERED = new Set(["timeout", "network", "upstream_unreachable", "http_502", "http_503", "http_504"]);
const UNKNOWN = "XO didn't answer, so it may still be deleting the project. Once it leaves your projects list, it's gone. "
  + "If it stays there, try again.";

/** @param {unknown} error */
const refusal = (error) => (error instanceof ApiError && UNANSWERED.has(error.code) ? UNKNOWN : said(error));

/** @param {Scope} scope @param {HTMLElement} root @param {() => void} changed @param {(project: string) => void} removed */
export function createProjectRemoval(scope, root, changed, removed) {
  /** @type {string | null} */ let project = null;
  let run = createScope(), v = blank(""), name = "";

  function stop() { run.dispose(); run = createScope(); project = null; v = blank(""); }
  scope.effect(() => () => run.dispose());

  /** What About shows, each when its read answers. Removing waits for neither, and nothing here looks at worktrees. */
  function load() {
    if (!project) return;
    const id = project, { signal } = run;
    api.commits(id, signal).then((found) => { if (!signal.aborted) { v.path = found.path; changed(); } }, () => {});
    api.status(signal).then((found) => {
      if (!signal.aborted) { v.repo = sharedEntry(found, id)?.repo ?? null; changed(); }
    }, () => {});
  }

  /** The server checks the folder itself and says why when it won't; its words stay on the page. */
  async function remove() {
    const id = project, { signal } = run;
    if (!id || !canRemove(v)) return;
    v.busy = "remove"; v.note = ""; v.failed = ""; changed();
    try {
      await api.remove(id, v.typed.trim(), signal);
      if (!signal.aborted) removed(id);
    } catch (error) {
      if (signal.aborted) return;
      v.busy = ""; v.failed = refusal(error);
      changed();
    }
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
    if (act === "remove") void remove();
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
    open(next, label) { stop(); project = next; name = label; v = blank(next); load(); },
    stop,
    html: () => (project ? removalHtml(v, name) : ""),
  };
}
