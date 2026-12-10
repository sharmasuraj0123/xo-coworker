// @ts-check

import { api } from "../../core/platform/api.js";
import { sessionsApi } from "../../core/platform/sessions-response.js";
import { usageApi } from "../../core/platform/usage-response.js";
import { createUsagePage } from "./page.js";
import { createUsageSource } from "./source.js";

/** @type {import("../../core/kernel/types").ModuleDef} */
export const usageModule = {
  manifest: { id: "xo.usage", version: "1.0.0", kernel: "^1.1.0", needs: ["settings", "world"] },
  activate(ctx) {
    const settings = ctx.use("settings");
    const source = createUsageSource({
      world: ctx.use("world"), fetchRuntimes: (signal) => api.runtimes({ signal }),
      readUsage: usageApi.runtime, readSessions: sessionsApi.report,
    });
    const page = createUsagePage(settings, source);
    ctx.effect(() => page.dispose);
    ctx.effect(() => settings.bindPage("usage", page));
  },
};
