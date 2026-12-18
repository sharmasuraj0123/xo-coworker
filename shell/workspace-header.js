// @ts-check
import { requireHtml } from "../core/platform/dom.js";
import { redraw } from "../core/ui/redraw.js";
import { xi } from "../core/ui/icons/icon.js";

/** The Workspace start: what to ask over the composer, and the way back to the chat. @param {() => string} view @param {() => boolean} start */
export function createWorkspaceHeader(view, start) {
  return function wsHeadRender() {
    const box = requireHtml("#ws-head");
    const on = view() === "ws" && start();
    if (box.hidden !== !on) box.hidden = !on;
    if (!on) return;
    redraw(box, `<button type="button" class="wsh-older" data-ws-older>${xi("chevron-up")}<span>Earlier messages</span></button>` +
      `<h2 class="wsh-h">What should get done?</h2>`);
  };
}
