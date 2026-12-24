// @ts-check
import { esc } from "../../core/platform/util.js";
import { ICON } from "../../core/ui/icons/names.js";

/** @typedef {import("./groups-types.d.ts").ThreadInfo & { label?: string | null, canDelete?: boolean }} MenuThread */

/** @typedef {{ panelThreads: ReturnType<typeof import("./groups.js").createThreadGroups>["panelThreads"], SH: { enabled: boolean }, movable: (t: MenuThread) => boolean, isBusy: (t: MenuThread) => boolean }} MenuDeps */

/** @param {MenuDeps} options */
export function createThreadMenu({ panelThreads, SH, movable, isBusy }) {
  /** @param {MenuThread} t */
  function threadSiblings(t) {
    const list = panelThreads("t:" + t.id).flatMap((g) => g.rows).filter((r) => !r.coord).map((r) => r.go);
    const i = list.indexOf("t:" + t.id);
    return { prev: i > 0 ? list[i - 1] : null, next: i >= 0 && i < list.length - 1 ? list[i + 1] : null };
  }
  /** @param {MenuThread} t */
  function threadMenuHtml(t, where = "main") {
    const sib = threadSiblings(t), item = /** @param {string} attrs @param {string} icon @param {string} words */ (attrs, icon, words, off = false) => `<button type="button" role="menuitem" ${attrs}${off ? ' aria-disabled="true"' : ""}>${icon}<span>${words}</span></button>`;
    const sep = '<span class="tw-sep" role="separator"></span>';
    const groups = [
      [item(`data-tgo="${esc(sib.prev || "")}"`, ICON.up, "Previous thread", !sib.prev), item(`data-tgo="${esc(sib.next || "")}"`, ICON.down, "Next thread", !sib.next),
        where === "page" ? item(`data-tp-main="${esc(t.id)}"`, ICON.toMain, "Open in main chat") : item(`data-tside="${esc(t.id)}"`, ICON.split, "Open beside its project's chat")],
      [SH.enabled ? item(`data-shell="t:${esc(t.id)}"`, ICON.shell, "Open a shell in its worktree") : "",
        t.branch ? item(`data-tcopy="${esc(t.branch)}"`, ICON.copy, "Copy branch name") : ""],
      [item('data-tfield="title"', ICON.edit, "Rename"), item('data-tfield="label"', ICON.tag, t.label ? "Change label" : "Add a label"), t.label ? item('data-tfield="clear-label"', ICON.tagRemove, "Remove the label") : "",
        movable(t) ? item(`data-tmove="${esc(t.id)}"`, ICON.swap, "Continue on another runtime…") : "",
        isBusy(t) ? item("data-chat-stop", ICON.stop, "Stop") : ""],
      [t.canDelete ? item(`data-tdel="${esc(t.id)}" class="tw-danger"`, ICON.del, "Delete thread…") : ""],
    ].map((g) => g.filter(Boolean).join("")).filter(Boolean);
    return `<span class="tw-menu" role="menu" tabindex="-1">${groups.join(sep)}</span>`;
  }
  return threadMenuHtml;
}
