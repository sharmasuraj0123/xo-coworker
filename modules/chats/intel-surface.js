// @ts-check
import { sheetGesture } from "../../shell/gestures.js";
import { requireHtml } from "../../core/platform/dom.js";
import { ownLayer } from "../../shell/layers.js";

/** @typedef {ReturnType<typeof mountIntelligence>} IntelligenceSurface */

import { pressEntry, valuePress } from "../../shell/conversation-press.js";
import { sessionOf } from "../../shell/place-context.js";
import { usable } from "../../core/ui/a11y/focus.js";
import { rtName } from "../../core/services/runtimes.js";
import { createRecordLines } from "./record-lines.js";
import { createIntel } from "./intel.js";
import { createProjectSettings } from "./project-settings.js";

/** @param {import("../../core/kernel/types").ModuleContext} ctx */
function mountIntelligence(ctx) {
  const world = ctx.use("world"), shape = ctx.use("shape"), navigation = ctx.use("navigation");
  const announce = ctx.use("announce"), conversation = ctx.use("conversationSession"), notices = ctx.use("notices");
  const lines = createRecordLines({ view: ctx.use("currentView"), localMessages: conversation.localMessages, announce,
    schedule: () => ctx.invalidate("workspace"), heraldShow: notices.show, placeRegion: conversation.region,
    dismissRecord: (id) => notices.dismiss((notice) => notice.undo === id),
  });
  ctx.contribute("conversation.press", pressEntry("record-undo", valuePress("data-rec-undo", lines.undoRecord)));
  const intelligence = createIntel({
    world, PROJ: ctx.use("projectName"), simple: () => shape.opts("xo:composer/intel").mode === "simple",
    record: lines.recordLine, onChange: () => ctx.emit("app:intelligence-changed"),
    onMoved(thread, runtime) {
      announce(`Continuing on ${rtName(runtime)}. This thread is frozen; write in it to pick it back up.`);
      if (thread) navigation.go("t:" + thread.id, { focus: true });
    },
    onProject: (project) => settings.open(project),
  });
  const icons = ctx.optional("projectIcons");
  const settings = createProjectSettings({ world, writes: intelligence.writes, PROJ: ctx.use("projectName"),
    iconOf: (project) => (icons ? icons.projectIcon(project) : "") });
  ctx.contribute("header.action", {
    id: "project-settings", label: "Project settings", icon: "gear", bare: true, order: 90,
    when: (at) => !!at.project && at.project !== "workspace",
    onPress: (at) => { if (at.project) settings.open(at.project); },
  });
  ctx.contribute("workspace.paint", { id: "project-settings", order: 81, paint: () => settings.sync() });

  /** @param {string} session @param {HTMLElement | null} chip */
  function toggle(session, chip) {
    if (intelligence.isOpen) intelligence.close();
    else intelligence.open(session, chip);
  }

  /** @param {string} session @param {HTMLElement | null} chip */
  function openAlternate(session, chip) {
    const choice = intelligence.runtimeChoice(session);
    const alternate = choice.list.find((candidate) => candidate.id !== choice.on && candidate.usable);
    if (!alternate) return false;
    intelligence.open(session, chip, { rt: alternate.id });
    return true;
  }

  function activate() {
    const sessions = [];
    for (const composer of conversation.focus.composers()) if (usable(composer.iq)) sessions.push(sessionOf(composer.view));
    intelligence.activate(sessions);
  }

  ctx.effect(() => () => { lines.dispose(); intelligence.dispose(); settings.dispose(); });
  ctx.on("app:view-preparing", () => intelligence.close({ restore: false }));
  ctx.on("app:model-servers-changed", ({ runtime }) => { intelligence.refreshModels(runtime); settings.refreshModels(runtime); });
  return { intelligence, toggle, openAlternate, activate, undoRecord: lines.undoRecord };
}

/** @type {import("../../core/kernel/types").ModuleDef} */
export const intelModule = {
  manifest: { id: "xo.intelligence", version: "1.0.0", kernel: "^1.1.0", core: true,
    needs: ["world", "shape", "navigation", "announce", "conversationSession", "notices", "currentView", "projectName"],
    optional: ["projectIcons"],
    contributes: ["conversation.press:record-undo", "header.action:project-settings", "workspace.paint:project-settings"],
    provides: ["intelligence"] },
  activate(ctx) {
    const intelligence = mountIntelligence(ctx);
    ctx.on("workspace:painted", intelligence.activate);
    const picker = intelligence.intelligence;
    const pop = requireHtml("#iq-pop");
    sheetGesture(ctx, { host: pop, open: () => picker.isOpen && pop.classList.contains("is-sheet"), close: () => picker.close() });
    ownLayer(ctx, { id: "intel", open: () => picker.isOpen, close: () => { picker.close(); } });
    ctx.provide("intelligence", intelligence);
  },
};
