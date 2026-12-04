// @ts-check

import { createScope } from "../../core/kernel/scope.js";
import { api } from "../../core/platform/api.js";
import { requireHtml } from "../../core/platform/dom.js";
import { createDialog } from "../../core/ui/components/dialog.js";
import { ICON } from "../../core/ui/icons/names.js";

/** @import { UpdateBranches } from "../../core/platform/coworker-updates-response.js" */

/** @import { ModuleContext } from "../../core/kernel/types.d.ts" */

/** @param {Pick<ModuleContext, "effect" | "listen">} scope @param {(branches: UpdateBranches) => void} apply */
export function createUpdateConfirm(scope, apply) {
  const dialog = createDialog();
  dialog.setAttribute("aria-labelledby", "set-updates-title");
  dialog.innerHTML = `<form method="dialog">
    <header class="dlg-head">
      <span class="dlg-ic set-update-icon" aria-hidden="true">${ICON.retry}</span>
      <div><h2 id="set-updates-title">Update this Space?</h2>
        <p>XO Space and Coworker can restart during the update.</p></div>
    </header>
    <div class="set-confirm">
      <p class="set-update-targets" data-update-targets></p>
      <p data-update-turns role="status"></p>
      <p>Restart the Space to undo the update.</p>
    </div>
    <footer class="dlg-foot">
      <button type="button" class="btn" data-update="cancel" autofocus>Cancel</button>
      <button type="button" class="btn btn-danger" data-update="confirm">Update and restart</button>
    </footer>
  </form>`;
  const targets = requireHtml("[data-update-targets]", undefined, dialog);
  const turns = requireHtml("[data-update-turns]", undefined, dialog);
  const confirm = requireHtml('[data-update="confirm"]', "button", dialog);

  /** @type {{ branches: UpdateBranches, request: ReturnType<typeof createScope> } | null} */
  let pending = null;

  function close() {
    pending?.request.dispose();
    pending = null;
    if (dialog.open || dialog.hasAttribute("open")) dialog.close();
  }

  /** @param {UpdateBranches} branches */
  async function open(branches) {
    if (pending) return;
    const request = createScope();
    pending = { branches, request };
    targets.textContent = `xo-space → ${branches.space_branch} · xo-coworker → ${branches.coworker_branch}`;
    turns.textContent = "Counting running agent turns…";
    confirm.disabled = true;
    if (!dialog.isConnected) document.body.append(dialog);
    dialog.showModal();
    try {
      const count = (await api.active({ signal: request.signal })).turns.length;
      if (request.signal.aborted) return;
      turns.textContent = count === 0 ? "No agent turns are running."
        : count === 1 ? "1 running agent turn will be interrupted and requeued."
          : `${count} running agent turns will be interrupted and requeued.`;
    } catch {
      if (request.signal.aborted) return;
      turns.textContent = "The active-turn count is unavailable. Any running turns will be interrupted and requeued.";
    }
    confirm.disabled = false;
  }

  scope.listen(dialog, "keydown", (event) => event.stopPropagation());
  scope.listen(dialog, "cancel", (event) => { event.preventDefault(); close(); });
  scope.listen(requireHtml('[data-update="cancel"]', "button", dialog), "click", close);
  scope.listen(confirm, "click", () => {
    if (!pending || confirm.disabled) return;
    const { branches } = pending;
    close();
    apply(branches);
  });
  scope.effect(() => () => { close(); dialog.remove(); });
  return { open, close };
}
