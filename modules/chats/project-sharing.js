// @ts-check

// Project settings › Sharing: reads the relay, the project's commits and its members; applies, shares and revokes.

import { createScope } from "../../core/kernel/scope.js";
import { SPACE_ID, projectSharingApi as api } from "../../core/platform/project-sharing-response.js";
import { count } from "../../core/platform/words.js";
import { sharingHtml, sharingState } from "./project-sharing-view.js";

/** @import { SharingView } from "./project-settings-types.js" */

/** @typedef {ReturnType<typeof createScope>} Scope */

/** The server's words for a failure. @param {unknown} error */
export const said = (error) => (error instanceof Error ? error.message : "XO couldn't finish the request.");

/** @returns {SharingView} */
const blank = () => ({ name: "", status: null, commits: null, members: null, errors: {}, busy: "", asking: "",
  draft: "", shareErr: "", note: "", failed: "" });

/** @param {string} value @param {string | null | undefined} own */
function shareRefusal(value, own) {
  if (!value) return "Paste their Space ID first.";
  if (!SPACE_ID.test(value)) return "A Space ID has no spaces and is at most 100 characters. Copy it again from their Settings.";
  return value === own ? "That's this Space's own ID. Paste the other Space's." : "";
}

/** The relay takes about a second to run the check it was asked for. */
const SETTLE_MS = 1500;

/** @param {Scope} scope @param {HTMLElement} root @param {() => void} changed @param {{ settleMs?: number }} [timing] */
export function createProjectSharing(scope, root, changed, { settleMs = SETTLE_MS } = {}) {
  /** @type {string | null} */ let project = null;
  let run = createScope(), v = blank();

  const focus = (/** @type {string} */ selector) => {
    const el = root.querySelector(selector);
    if (el instanceof HTMLElement) el.focus({ preventScroll: true });
  };
  const focusRevoke = (/** @type {string} */ space) => {
    const el = [...root.querySelectorAll('[data-shr="revoke"]')].find((b) => b.getAttribute("data-ws") === space);
    if (el instanceof HTMLElement) el.focus({ preventScroll: true });
    else focus("#ps-title");
  };

  function stop() { run.dispose(); run = createScope(); project = null; v = blank(); }
  scope.effect(() => () => run.dispose());

  /** Everything again; members only when the relay says another Space has access, or `members` asks. */
  async function load(members = false) {
    if (!project) return;
    const id = project, { signal } = run;
    const [status, commits] = await Promise.allSettled([api.status(signal), api.commits(id, signal)]);
    if (signal.aborted) return;
    v.errors = {};
    if (status.status === "fulfilled") v.status = status.value; else v.errors.status = said(status.reason);
    if (commits.status === "fulfilled") v.commits = commits.value; else v.errors.commits = said(commits.reason);
    if (members || (v.status && sharingState(v.status, id) === "shared")) {
      try { v.members = await api.members(id, signal); } catch (error) { if (!signal.aborted) v.errors.members = said(error); }
      if (signal.aborted) return;
    } else v.members = null;
    changed();
  }

  /** One write at a time; then what it did, or why not. @param {string} busy @param {(signal: AbortSignal) => Promise<string>} write */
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

  async function check() {
    const ok = await writing("check", async (signal) => {
      await api.check(signal);
      await new Promise((resolve) => run.timeout(() => resolve(undefined), settleMs));
      return "";
    });
    if (ok) await load();
  }

  async function apply() {
    const id = project;
    if (!id || !(await writing("apply", async (signal) => {
      const { applied } = await api.apply(id, signal);
      return applied ? `Applied ${count(applied, "commit")}. Your copy is up to date.` : "Your copy was already up to date.";
    }))) return;
    await load();
    focus("#ps-title");
  }

  /** @param {string} space */
  async function revoke(space) {
    const id = project;
    if (!id) return;
    const ok = await writing(`revoke:${space}`, async (signal) => {
      await api.revoke(id, space, signal);
      return `Revoked ${space}. It keeps the copy it has and gets nothing new from you.`;
    });
    v.asking = "";
    if (ok) await load(true);
    else changed();
    if (ok) focus("#ps-title");
    else focusRevoke(space);
  }

  async function share() {
    const id = project, space = v.draft.trim();
    if (!id || v.busy) return;
    v.shareErr = shareRefusal(space, v.status?.own_workspace_id);
    if (v.shareErr) { changed(); focus("#shr-id"); return; }
    const ok = await writing("share", async (signal) => {
      await api.share(id, space, signal);
      return `Shared with ${space}. Their Space adds it at its next check.`;
    });
    if (ok) { v.draft = ""; await load(true); }
    focus("#shr-id");
  }

  scope.listen(root, "click", (event) => {
    const button = project && event.target instanceof Element ? event.target.closest("[data-shr]") : null;
    if (!button || button.getAttribute("aria-disabled") === "true") return;
    const act = button.getAttribute("data-shr"), space = button.getAttribute("data-ws") ?? "";
    if (act === "check") void check();
    else if (act === "apply") void apply();
    else if (act === "revoke" && !v.busy) { v.asking = space; changed(); focus('[data-shr="keep"]'); }
    else if (act === "keep") { const was = v.asking; v.asking = ""; changed(); focusRevoke(was); }
    else if (act === "revoke-yes") void revoke(space);
  });
  scope.listen(root, "submit", (event) => {
    if (!project || !(event.target instanceof Element) || !event.target.hasAttribute("data-shr-form")) return;
    event.preventDefault();
    void share();
  });
  scope.listen(root, "input", (event) => {
    if (!project || !(event.target instanceof HTMLInputElement) || event.target.id !== "shr-id") return;
    v.draft = event.target.value;
    if (v.shareErr) { v.shareErr = ""; changed(); }
  });

  return {
    /** @param {string} next @param {string} name */
    open(next, name) { stop(); project = next; v.name = name; void load(); },
    stop,
    html: () => (project ? sharingHtml(v, project) : ""),
  };
}
