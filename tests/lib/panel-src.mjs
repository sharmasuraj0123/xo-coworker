// The panel's source, every script under shell/panel in one text, for the tests that read it.
import { readdirSync, readFileSync } from "node:fs";

const root = new URL("../../shell/panel/", import.meta.url);
export const PANEL_FILES = readdirSync(root, { recursive: true }).map(String).filter((f) => f.endsWith(".js") && !f.includes("tests"))
  .sort().map((f) => `shell/panel/${f}`);
export const panelSrc = PANEL_FILES.map((f) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8")).join("\n");
