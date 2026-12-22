// @ts-check

import assert from "node:assert/strict";
import { test } from "node:test";
import { publishedRules } from "./lib/css-snapshot.mjs";
import { valueTokens } from "../tools/conformance/css-values.mjs";

const sizes = ["meta", "ui", "code", "read", "title", "input", "heading", "display", "hero"];
const heights = ["meta", "ui", "read", "title", "heading", "display", "hero"];
const weights = ["regular", "read", "medium", "strong"];
const roles = new Set([
  ...sizes.map((role) => "--fs-" + role),
  ...heights.map((role) => "--lh-" + role),
  ...weights.map((role) => "--fw-" + role),
]);
const rules = publishedRules().filter(({ f }) => !f?.startsWith("/apps-host/"));

test("published type declarations use the shared roles and avoid bold meta text", () => {
  for (const { f, sel, declarations } of rules) {
    if (f === "/core/ui/tokens.css") continue;
    const location = f + " " + sel;
    let meta = false;
    let strong = false;
    for (const { p, v } of declarations) {
      const parts = valueTokens(v).map(({ text }) => text).filter((text) => text.trim());
      for (const name of parts) {
        if (/^--(?:fs|fw|lh)-/.test(name)) assert.ok(roles.has(name), location + " " + name);
      }
      if (p === "font" || p === "font-size") {
        assert.ok(!/^\d+(?:\.\d+)?px$/.test(parts[0] ?? ""), location);
        meta ||= parts.includes("--fs-meta");
      }
      if (p === "font" || p === "font-weight") {
        assert.ok(!/^\d{3}$/.test(parts[0] ?? ""), location);
        strong ||= parts.includes("--fw-strong");
      }
    }
    assert.ok(!(meta && strong), location);
  }
});
