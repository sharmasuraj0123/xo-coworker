// @ts-check

// Settings › Workspace: this Space's id, owner and verified accounts, then the folders it keeps projects and its own data in.

import { createScope } from "../../core/kernel/scope.js";
import { COPY_REFUSED, copyText } from "../../core/platform/clipboard.js";
import { runtimeConfigApi } from "../../core/platform/runtime-config-response.js";
import { spaceServerApi } from "../../core/platform/space-server-response.js";
import { spaceSetupApi } from "../../core/platform/space-setup-response.js";
import { esc } from "../../core/platform/util.js";
import { redraw } from "../../core/ui/redraw.js";
import { failureText } from "./connector-row.js";
import { restartAndWait } from "./server.js";
import { dirty, foldersHtml, restartMoves, spaceRows, typed } from "./workspace-view.js";

/** @import { SpaceSetup } from "../../core/platform/space-setup-response.js" */

/** @import { Roots, RuntimeConfig } from "../../core/platform/runtime-config-types.d.ts" */

/** @import { FoldersState } from "./workspace-view.js" */

const CHECKING = `<p class="set-note"><i class="spin" aria-hidden="true"></i> Checking…</p>`;
/** @param {string} text */
const errHtml = (text) => `<p class="set-err" role="alert">${esc(text)}</p>`;
/** @param {string} id @param {string} title @param {string} body */
const section = (id, title, body) => `<section class="set-sec" aria-labelledby="${id}"><h3 id="${id}">${title}</h3>${body}</section>`;

/** @param {{ announce: (text: string) => void, scope?: ReturnType<typeof createScope> }} options */
export function createWorkspace({ announce, scope = createScope() }) {
  const { signal } = scope;
  const box = () => document.getElementById("settings")?.querySelector('[data-page="workspace"] .set-live') ?? null;
  /** @type {SpaceSetup | null} */
  let setup = null;
  /** @type {Omit<FoldersState, "config"> & { config: RuntimeConfig | null }} */
  const folders = { config: null, draft: null, phase: "", err: "" };
  let setupErr = "", configErr = "";
  const ready = () => (folders.config ? /** @type {FoldersState} */ (folders) : null);

  function draw() {
    const el = box(), s = ready();
    if (!el || signal.aborted) return;
    redraw(el, section("ws-space-h", "This Space", setup ? spaceRows(setup) : setupErr ? errHtml(setupErr) : CHECKING)
      + section("ws-folders-h", "Folders", s ? foldersHtml(s) : configErr ? errHtml(configErr) : CHECKING));
  }

  async function readSetup() {
    try { setup = await spaceSetupApi.status(signal); setupErr = ""; }
    catch (failure) {
      if (signal.aborted) return;
      setup = null;
      setupErr = failureText(failure, "Couldn’t read this Space’s details.");
    }
    draw();
  }

  async function readConfig() {
    try { folders.config = await runtimeConfigApi.read(signal); configErr = ""; }
    catch (failure) {
      if (signal.aborted) return;
      configErr = failureText(failure, "Couldn’t read the folders.");
    }
    draw();
  }

  /** @param {FoldersState} s @returns {Promise<boolean>} */
  async function saveRoots(s) {
    const roots = typed(s);
    s.phase = "saving";
    draw();
    try {
      const body = { xo_projects_root: roots.xo_projects_root.trim(), quirq_state_root: roots.quirq_state_root.trim() };
      s.config = (await runtimeConfigApi.saveRoots(body, signal)).status;
      s.draft = null;
      return true;
    } catch (failure) {
      if (signal.aborted) return false;
      s.phase = "";
      s.err = failureText(failure, "Couldn’t save the folders.");
      draw();
      return false;
    }
  }

  async function save() {
    const s = ready();
    if (!s || s.phase) return;
    s.err = "";
    if (dirty(s) && !(await saveRoots(s))) return;
    if (s.config.roots.change_required && restartMoves(s.config)) { await restart(s); return; }
    s.phase = "";
    announce("Folders saved.");
    draw();
  }

  /** @param {FoldersState} s */
  async function restart(s) {
    s.phase = "restarting";
    draw();
    let failed = "";
    try { failed = await restartAndWait(scope, (await spaceServerApi.status(signal)).instance_id); }
    catch (failure) { failed = failureText(failure, "Couldn’t reach the server to restart it."); }
    if (signal.aborted) return;
    s.phase = "";
    s.err = failed;
    if (!failed) announce("The server restarted with the saved folders.");
    await readConfig();
  }

  async function copy() {
    const id = setup?.space.id;
    if (id) announce(await copyText(id) ? "Space ID copied." : COPY_REFUSED);
  }

  const root = /** @type {HTMLElement} */ (document.querySelector("#settings"));
  scope.listen(root, "click", (e) => {
    const b = e.target instanceof Element ? e.target.closest("[data-ws]") : null;
    if (!b || !box()?.contains(b) || b.getAttribute("aria-disabled") === "true") return;
    if (b.getAttribute("data-ws") === "copy") void copy();
    else void save();
  });
  scope.listen(root, "input", (e) => {
    const input = e.target instanceof Element && e.target.matches("input[data-ws-root]") && box()?.contains(e.target)
      ? /** @type {HTMLInputElement} */ (e.target) : null;
    const key = input?.dataset.wsRoot, s = ready();
    if (!input || (key !== "xo_projects_root" && key !== "quirq_state_root") || !s || s.phase) return;
    s.draft = { ...typed(s), [key]: input.value };
    s.err = "";
    draw();
  });

  return {
    /** The page was opened: read who this Space is and its folders again; a change being typed stays. */
    open() {
      draw();
      void readSetup();
      if (!folders.phase) void readConfig();
    },
    dispose: scope.dispose,
  };
}
