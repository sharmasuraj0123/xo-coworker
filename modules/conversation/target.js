// @ts-check

import { esc } from "../../core/platform/util.js";
import { projectTags } from "../../core/services/world/conversation.js";
import { ICON } from "../../core/ui/icons/names.js";
import { aimOf } from "./aim.js";
import { paintComposerTarget } from "./target-markup.js";

/** @import { TargetDeps, Thread, Composer } from "./target-types.d.ts" */

/** @param {TargetDeps} options */
export function createComposerTarget({
  MK, world, CH, PHONE, PROJ, convThread, convProject, liveBlock, hushed = () => false, isBusy, sendWhileRunning, noun,
}) {
  /** @param {Thread} t */
  function threadTargetHtml(t) {
    if (t.frozen) return `<span class="tg-t">${ICON.thread}</span><span><span class="tg-w">Reply in </span><b>this ${noun("thread")}</b></span><span class="muted">· sending picks it back up</span>`;
    const how = isBusy(t) && t.state !== "resolved" ? sendWhileRunning(t) : null;
    const tail = how === "steered" ? `<span class="muted">· sent into the current turn</span>` : how === "queued" ? `<span class="muted">· queued for the next turn</span>` : "";
    return `<span class="tg-t">${ICON.thread}</span><span><span class="tg-w">Reply in </span><b>this ${noun("thread")}</b></span>${tail}`;
  }

  /** @param {string} text */
  function workspaceTargetHtml(text) {
    const tagged = projectTags(text, world.state.projects).filter((tag) => tag.pid !== "workspace");
    const to = `<span class="tg-w">To the </span><b>Workspace</b><span class="tg-w"> coordinator</span>`;
    if (!tagged.length) return `${ICON.arrow}<span>${to}</span><span class="muted">· @ to pass it to a project</span>`;
    const names = tagged.map((tag) => `<b>${esc(PROJ(tag.pid))}</b>`).join(", ");
    return `${ICON.arrow}<span>${to}<span class="muted"> · passed to ${names}</span></span>`;
  }

  /** @param {Composer} [K] */
  function targetLineRender(K = MK) {
    const { pid } = aimOf(K.view, K.say.value, world.state.projects);
    const t = convThread(K.view);
    const block = liveBlock(K.view, K.say.value);
    let html;
    if (block && !hushed(block)) html = `<span class="tg-warn">${ICON.pause}</span><span>Sending is paused · ${esc(block)}</span>`;
    else if (pid === "workspace") html = `${ICON.arrow}<span><span class="tg-w">To the </span><b>Workspace</b><span class="tg-w"> coordinator</span></span>`;
    else if (pid) html = `${ICON.arrow}<span>New work for <b>${esc(PROJ(pid))}</b></span>`;
    else if (t) html = threadTargetHtml(t);
    else if (K.view === "ws") html = workspaceTargetHtml(K.say.value);
    else html = `${ICON.arrow}<span><span class="tg-w">To the </span><b>${esc(PROJ(convProject(K.view)))}</b><span class="tg-w"> coordinator</span></span>`;
    paintComposerTarget(K.target, html);
    K.target.title = K.view === "ws" ? "Pass it to a project (@)" : "Aim at a project (@)";
  }

  /** @param {Composer} [K] */
  function syncPlaceholder(K = MK) {
    if (CH.isChats(K.view)) { const ph = CH.placeholder(K.view); if (K.say.placeholder !== ph) { K.say.placeholder = ph; K.label.textContent = ph; } return; }
    const t = convThread(K.view), pid = convProject(K.view);
    // (a thread that isn't here has no project to name: its composer isn't drawn, and its label says only "Message")
    const ph = t ? (t.state === "resolved" ? "Reply to reopen it…" : t.frozen ? "Write here to pick this thread back up…" : "Reply to the agent…") : K.view === "home" ? (PHONE.matches ? "What should get done?" : "What should get done? Use @project to aim it") : K.view === "ws" ? "Ask anything across your projects…" : pid ? `Message ${PROJ(pid)}…` : "Message";
    if (K.say.placeholder !== ph) { K.say.placeholder = ph; K.label.textContent = ph; }
  }

  return { targetLineRender, syncPlaceholder };
}
