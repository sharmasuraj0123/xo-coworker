// @ts-check

import { coworkerUpdatesApi } from "../../core/platform/coworker-updates-response.js";
import { ApiError, coderHeaders } from "../../core/platform/http.js";
import { requireHtml } from "../../core/platform/dom.js";
import { reportFailure } from "../../core/platform/util.js";
import { ICON } from "../../core/ui/icons/names.js";
import { createUpdateConfirm } from "./update-confirm.js";

/** @import { ModuleContext } from "../../core/kernel/types.d.ts" */

/** @import { RepoUpdate, UpdateBranches, UpdateStatus } from "../../core/platform/coworker-updates-response.js" */

const repos = /** @type {const} */ (["space", "coworker"]);
const phaseLabels = {
  starting: "Starting update", prepare: "Preparing update", backend: "Updating xo-space", frontend: "Updating xo-coworker",
};

/** @param {typeof repos[number]} repo */
function repoRow(repo) {
  const name = `xo-${repo}`;
  return `<div class="set-row set-update-repo">
    <div class="set-l"><b>${name}</b>
      <span data-update="${repo}-comparison">—</span>
    </div>
    <xo-select data-update="${repo}" aria-label="${name} branch">
      <option value="main" selected>main</option>
    </xo-select>
  </div>`;
}

const panel = `
  <div class="set-sec"><h3>Updates</h3>${repos.map(repoRow).join("")}</div>
  <div class="set-update-actions">
    <p class="set-note" role="status" data-update="status">Check for updates to load branches and versions.</p>
    <div class="set-fa">
      <button type="button" class="btn" data-update="check">
        <span class="spin" data-update="spinner" aria-hidden="true" hidden></span>${ICON.sync}Check for updates
      </button>
      <button type="button" class="btn btn-danger" data-update="apply">${ICON.download}Update</button>
    </div>
    <div class="set-err" role="alert" data-update="error" hidden></div>
  </div>`;

/** @param {HTMLElement} el @param {string} value */
function write(el, value) {
  if (el.textContent !== value) el.textContent = value;
}

/** @param {(key: string) => HTMLElement} field @param {typeof repos[number]} repo @param {RepoUpdate} result */
function showRepo(field, repo, result) {
  const picker = field(repo);
  const options = [...new Set([result.branch, ...result.branches])];
  picker.querySelectorAll("option").forEach((option) => option.remove());
  for (const branch of options) {
    const option = document.createElement("option");
    option.value = branch;
    option.textContent = branch;
    option.toggleAttribute("selected", branch === result.branch);
    picker.append(option);
  }
  picker.title = result.branch;
  const { branch, latest, changed_files: count } = result;
  const differences = count === 1 ? "1 file differs" : `${count} files differ`;
  const comparison = latest === null ? "No such branch"
    : count === 0 ? `Up to date with ${branch}` : `${differences} from ${branch} (${latest.slice(0, 7)})`;
  write(field(`${repo}-comparison`), comparison);
}

/** @param {unknown} error @param {string} fallback */
function messageOf(error, fallback) {
  if (!(error instanceof ApiError)) return fallback;
  if (error.code === "github_unreachable") return "Can’t reach GitHub. Try checking again.";
  if (error.status === 404) return "Updates are unavailable in this version of XO Space.";
  return error.message || fallback;
}

/** @param {unknown} error */
function restarting(error) {
  return error instanceof ApiError && ([404, 502, 503, 504].includes(error.status)
    || error.code === "network" || error.code === "timeout");
}

/** @param {AbortSignal} signal */
async function servedVersion(signal) {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(2000)]);
  try {
    const reply = await fetch("/", { method: "HEAD", cache: "no-store", headers: coderHeaders(), signal: deadline });
    return reply.ok ? reply.headers.get("X-XO-UI-Version") : null;
  } catch (error) {
    if (!deadline.aborted && !(error instanceof TypeError)) reportFailure(error);
    return null;
  }
}

/** @param {HTMLElement} root @param {Pick<ModuleContext, "effect" | "listen" | "signal" | "timeout">} scope */
export function mountUpdates(root, scope, reload = () => location.reload()) {
  root.innerHTML = panel;
  const version = document.querySelector('meta[name="xo-ui-version"]')?.getAttribute("content");
  const { signal } = scope;
  /** @param {string} key */
  const field = (key) => requireHtml(`[data-update="${key}"]`, undefined, root);
  const checkButton = requireHtml('[data-update="check"]', "button", root);
  const spinner = field("spinner");
  const updateButton = requireHtml('[data-update="apply"]', "button", root);
  const statusLine = field("status"), errorLine = field("error");
  const branches = { space_branch: "main", coworker_branch: "main" };
  /** @type {UpdateStatus | null} */
  let status = null;
  let checked = false, busy = false, running = false;
  /** @type {string | null} */
  let runId = null;
  const confirm = createUpdateConfirm(scope, (targets) => { void apply(targets); });

  function ready() {
    return !busy && !running && checked && status?.update_available === true
      && !!status.space.latest && !!status.coworker.latest;
  }

  function controls() {
    checkButton.setAttribute("aria-disabled", String(busy || running));
    updateButton.setAttribute("aria-disabled", String(!ready()));
    for (const repo of repos) field(repo).setAttribute("aria-disabled", String(busy || running || !status));
  }

  /** @param {string} statusText @param {string} [errorText] */
  function say(statusText, errorText = "") {
    write(statusLine, statusText);
    statusLine.hidden = !statusText;
    errorLine.hidden = !errorText;
    write(errorLine, errorText);
  }

  async function check() {
    if (busy || running) return;
    busy = true;
    checked = false;
    checkButton.setAttribute("aria-busy", "true");
    spinner.hidden = false;
    controls();
    say("Checking for updates…");
    try {
      status = await coworkerUpdatesApi.status(branches, signal);
      for (const repo of repos) showRepo(field, repo, status[repo]);
      checked = true;
      if (status.running) follow(null, "An update is already running.");
      else if (!status.space.latest || !status.coworker.latest) say("Choose an available branch and check again.");
      else say(status.update_available ? "Update available." : "Both repositories are up to date.");
    } catch (error) {
      if (!signal.aborted) say("", messageOf(error, "Couldn’t check for updates."));
    } finally {
      busy = false;
      if (!signal.aborted) {
        spinner.hidden = true;
        checkButton.setAttribute("aria-busy", "false");
        controls();
      }
    }
  }

  /** @param {UpdateBranches} targets */
  async function apply(targets) {
    if (!ready()) return;
    busy = true;
    controls();
    say("Starting update…");
    try {
      const receipt = await coworkerUpdatesApi.apply(targets, signal);
      follow(receipt.run_id, "Starting update…");
    } catch (error) {
      if (signal.aborted) return;
      if (error instanceof ApiError && error.code === "update_running") follow(null, "An update is already running.");
      else {
        if (error instanceof ApiError && error.code === "unknown_branch") checked = false;
        say("", messageOf(error, "Couldn’t start the update."));
      }
    } finally {
      busy = false;
      if (!signal.aborted) controls();
    }
  }

  /** @param {string | null} id @param {string} label */
  function follow(id, label) {
    if (signal.aborted || running) return;
    runId = id;
    running = true;
    checked = false;
    controls();
    say(label);
    void poll();
  }

  async function poll() {
    try {
      const run = await coworkerUpdatesApi.latest(signal);
      if (runId === null || runId === run.run_id) {
        runId = run.run_id;
        if (run.phase === "failed") {
          running = false;
          controls();
          say("", run.message ? `Update failed. ${run.message}` : "Update failed.");
          return;
        }
        if (run.phase === "ok") { reload(); return; }
        const phase = phaseLabels[run.phase];
        say(run.message && run.message !== phase ? `${phase} · ${run.message}` : phase);
      }
    } catch (error) {
      if (signal.aborted) return;
      if (!restarting(error)) {
        running = false;
        controls();
        say("", messageOf(error, "Couldn’t follow the update."));
        return;
      }
      say("Restarting… Waiting for XO to reconnect.");
    }
    const latest = await servedVersion(signal);
    if (signal.aborted) return;
    if (version && latest && version !== latest) reload();
    else scope.timeout(() => { void poll(); }, 2000);
  }

  for (const repo of repos) {
    const picker = /** @type {HTMLElement & { value: string }} */ (field(repo));
    scope.listen(picker, "change", () => {
      if (busy || running) return;
      branches[`${repo}_branch`] = picker.value;
      picker.title = picker.value;
      checked = false;
      write(field(`${repo}-comparison`), "—");
      controls();
      say("Check for updates for the selected branches.");
    });
  }
  scope.listen(checkButton, "click", () => { void check(); });
  scope.listen(updateButton, "click", () => { if (ready()) void confirm.open({ ...branches }); });
  controls();
  return { closeConfirm: confirm.close, dispose: () => root.replaceChildren() };
}
