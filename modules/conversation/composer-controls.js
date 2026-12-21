// @ts-check

import { requireHtml } from "../../core/platform/dom.js";
import { esc } from "../../core/platform/util.js";
import { ICON } from "../../core/ui/icons/names.js";
import { xi } from "../../core/ui/icons/icon.js";
import { CONNECTING } from "../../core/services/world/conn.js";
import { RM } from "../../core/ui/motion.js";
import { redraw } from "../../core/ui/redraw.js";
import { paintComposerTarget } from "./target-markup.js";

/** @import { ComposerControlsDeps, Composer } from "./composer-types.d.ts" */

/** Send while XO connects: the spinner turns where the arrow will be. */
const CONNECTING_SPINNER = xi("spinner", "spin is-load");

/** @param {ComposerControlsDeps} options */
export function createComposerControls({ MK, CH, IQ, PHONE, STOP_ICON, sessionOf, filesHere, running, liveBlock, hushed = () => false }) {
  /** @type {WeakMap<HTMLElement, string>} */
  const markup = new WeakMap();
  /** @param {boolean} [fade] @param {Composer} [K] */
  function chipRender(fade = false, K = MK) {
    const chip = K.iq;
    if (!chip) return;
    const s = sessionOf(K.view);
    const chat = CH.isChats(K.view) && K === MK, fixed = chat && K.view !== "chats";
    const html = chat ? CH.chipHtml(K.view) : CH.isChats(K.view) || !IQ.kindOf(s) ? "" : IQ.chipHtml(s, PHONE.matches);
    chip.hidden = !html;
    if (chip.hidden) return;
    const title = chat ? CH.chipTitle(K.view) : IQ.chipTitle(s);
    chip.title = title;
    chip.setAttribute("aria-label", `Intelligence: ${title.replace(/ \([^)]*\)$/, "")}`);
    chip.setAttribute("aria-controls", chat ? "cs-pop" : "iq-pop");
    fixChip(chip, fixed);
    chip.classList.toggle("is-pinned", !chat && IQ.current(s).pinned);
    if (markup.get(chip) === html) return;
    const swap = () => { redraw(chip, html); markup.set(chip, html); };
    if (fade && markup.get(chip) && !RM.matches) {
      chip.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 80, fill: "forwards" }).finished.then(() => { swap(); chip.getAnimations().forEach((a) => a.cancel()); chip.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 80 }); });
    } else swap();
  }

  /** @param {Composer} [K] */
  function sendRender(K = MK) {
    const btn = K.send;
    const files = filesHere(K.view);
    const empty = !K.say.value.replace(/(^|\s)@[\w.-]+/, "").trim() && !files.count;
    const run = empty ? running(K.view) : null;
    const block = run ? null : liveBlock(K.view, K.say.value);
    const linking = block === CONNECTING;
    const mode = run ? "stop" : linking ? "wait" : "send";
    if (btn.dataset.mode !== mode) {
      btn.dataset.mode = mode;
      redraw(btn, run ? STOP_ICON : linking ? CONNECTING_SPINNER : ICON.send);
      btn.classList.toggle("is-stop", !!run);
      btn.classList.toggle("is-wait", linking);
    }
    btn.disabled = !run && (empty || !!block || files.busy || files.failed);
    const wait = linking ? "Connecting to XO"
      : files.busy ? "Waiting for the files to upload" : files.failed ? "A file didn't upload: retry or remove it" : "";
    btn.setAttribute("aria-label", run ? (run.kind === "coord" ? "Stop the reply" : "Stop this run") : wait ? `Send · ${wait}` : "Send");
    btn.title = run ? (run.kind === "coord" ? "Stop the coordinator" : "Stop the agent (it keeps what's done)") : wait || "Send (Enter)";
  }
  /** @param {HTMLElement} el @param {boolean} on */
  function fixChip(el, on) {
    el.classList.toggle("is-fixed", on);
    if (on) { el.setAttribute("aria-disabled", "true"); el.removeAttribute("aria-haspopup"); }
    else { el.removeAttribute("aria-disabled"); el.setAttribute("aria-haspopup", "dialog"); }
  }
  function chatTargetRender() {
    const view = MK.view;
    const block = liveBlock();
    const perm = requireHtml("#cs-perm", "button"), ph = CH.isChats(view) && (!block || hushed(block)) ? CH.permHtml(view) : "";
    perm.hidden = !ph;
    perm.title = CH.permTitle(view);
    fixChip(perm, view !== "chats");
    if (markup.get(perm) !== ph) { perm.innerHTML = ph; markup.set(perm, ph); }
    if (!CH.isChats(view)) { requireHtml("#target", "button").hidden = false; return false; }
    const html = CH.blocked(view) || !block || hushed(block) ? CH.targetHtml(view, MK.say.value) : `<span class="tg-warn">${ICON.pause}</span><span>Sending is paused · ${esc(block)}</span>`;
    paintComposerTarget(requireHtml("#target", "button"), html);
    requireHtml("#target", "button").hidden = !html;
    requireHtml("#target", "button").title = view === "chats" ? "A new chat, or the Workspace" : "";
    return true;
  }

  return { chipRender, sendRender, chatTargetRender };
}
