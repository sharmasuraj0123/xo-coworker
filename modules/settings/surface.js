// @ts-check

import { ICON } from "../../core/ui/icons/names.js";
import { onChange } from "../../core/platform/keys.js";
import { mountPreferences } from "./preferences.js";
import { createAccounts } from "./accounts.js";
import { createSettingsFrame } from "./frame.js";
import { createKeysPage } from "./keys-page.js";
import { SETTINGS_PAGE_OPEN } from "./page-events.js";
import { createSettingsSections } from "./sections.js";
import { mountHealth } from "./health.js";
import { mountServer } from "./server.js";
import { mountUpdates } from "./updates.js";
import { createSecrets } from "./secrets.js";
import { createWorkspace } from "./workspace.js";

/** @import { ModuleContext } from "../../core/kernel/types.d.ts" */

/** @import { SettingsSurfaceHost } from "./types.d.ts" */

/** @param {ModuleContext} ctx @param {SettingsSurfaceHost} host */
export function mountSettingsSurface(ctx, host) {
  const { el, at } = host;
  const shape = host.shape.mount(ctx);
  const nav = el.querySelector(".set-nav");
  const pages = el.querySelector(".set-page")?.parentElement;
  const box = el.querySelector("#set-keys-list");
  if (!(nav instanceof HTMLElement) || !pages || !(box instanceof HTMLElement)) throw new Error("Settings pages are missing");
  const announce = ctx.use("announce");
  mountPreferences(ctx, { ...host.preferences, shape: ctx.use("shape") }, announce);
  const runtimes = host.mountRuntimes({ scope: ctx, root: el });
  const keys = createKeysPage({ box, announce, resetIcon: ICON.retry });
  ctx.effect(() => () => { keys.dispose(); box.replaceChildren(); });
  const accounts = createAccounts({ announce });
  const workspace = createWorkspace({ announce });
  const secrets = createSecrets({ announce });
  const updatesRoot = el.querySelector('[data-page="updates"] .set-live');
  const updates = updatesRoot instanceof HTMLElement ? mountUpdates(updatesRoot, ctx) : null;
  ctx.effect(() => updates?.dispose);
  const serverRoot = el.querySelector('[data-live="server"]');
  const server = serverRoot instanceof HTMLElement ? mountServer(serverRoot, ctx) : null;
  ctx.effect(() => server?.dispose);
  const healthRoot = el.querySelector('[data-live="health"]');
  const health = healthRoot instanceof HTMLElement ? mountHealth(healthRoot, ctx) : null;
  ctx.effect(() => health?.dispose);
  ctx.effect(() => () => {
    accounts.dispose();
    el.querySelector('[data-page="accounts"] .set-live')?.replaceChildren();
  });
  ctx.effect(() => () => {
    workspace.dispose();
    el.querySelector('[data-page="workspace"] .set-live')?.replaceChildren();
  });
  ctx.effect(() => () => {
    secrets.dispose();
    el.querySelector('[data-page="secrets"] .set-live')?.replaceChildren();
  });
  const sections = createSettingsSections({
    places: ctx.places, nav, pages, at, pick: (id) => frame.setPage(id), isOpen: () => !el.hidden, onTabs: shape.apply,
  });
  ctx.effect(() => sections.destroy);
  const frame = createSettingsFrame({
    ...host,
    onPage(id) {
      if (id !== "updates") { updates?.closeConfirm(); server?.closeConfirm(); }
      if (id === "updates" && !el.hidden) server?.open();
      ctx.emit(SETTINGS_PAGE_OPEN, id);
      if (id === "runtimes" && !el.hidden) runtimes.open();
      if (id !== "runtimes") runtimes.close();
      if (id === "accounts") accounts.open();
      if (id === "workspace") workspace.open();
      if (id === "secrets") secrets.open();
      if (id === "shape") shape.open();
      sections.show(id);
    },
    beforeOpen() { host.beforeOpen(); sections.resume(); },
    onOpen(id) {
      if (id === "runtimes") runtimes.open();
      if (id === "updates") server?.open();
      if (id === "workspace") workspace.open();
      if (id === "secrets") secrets.open();
    },
    beforeClose() { keys.cancel(); updates?.closeConfirm(); server?.closeConfirm(); runtimes.close(); sections.hide(); },
  });
  ctx.effect(() => frame.dispose);
  ctx.effect(() => onChange(keys.render));
  const first = nav.querySelector("[data-set]")?.getAttribute("data-set");
  if (first && !nav.querySelector('[aria-selected="true"]')) frame.setPage(first);
  keys.render();
  return { open: frame.open, close: frame.close, capturing: keys.capturing };
}
