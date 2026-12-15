import assert from "node:assert/strict";
import { test } from "node:test";
import { declarationFiles, declarationsFor } from "./lib/css-snapshot.mjs";

const orbit = ".prow.busy .pr-orbit::before";
const animation = (value) => declarationsFor(orbit, "animation").find((row) => row.value === value);

test("the expanded busy ring turns every 2.8 seconds using only a transform", () => {
  assert.ok(animation("pr-ring-turn 2.8s linear infinite"));
  const keyframes = declarationsFor("to").filter((row) =>
    row.context.some(({ at, params }) => at === "keyframes" && params === "pr-ring-turn"));
  assert.deepEqual(keyframes.map(({ property, value }) => [property, value]), [["transform", "rotate(1turn)"]]);
  assert.equal(declarationsFor((selector) => selector.includes(".pr-ic"), "animation")
    .some(({ value }) => value.startsWith("pr-orbit ")), false);
});

test("the busy highlight holds still for reduced motion and is absent in the folded rail", () => {
  assert.ok(animation("none")?.context.some(({ at, params }) =>
    at === "media" && params === "(prefers-reduced-motion:reduce)"));
  assert.deepEqual(declarationsFor(".side-folded .pr-orbit", "display").map(({ value }) => value), ["none"]);
});

test("only the selected project shows a busy ring in the light theme", () => {
  for (const [property, value] of [["--pr-orbit-display", "none"], ["--pr-orbit-outline", "var(--edge-sidebar-icon-on)"]]) {
    const rules = declarationsFor(".side", property).filter((row) =>
      row.context.some(({ selector }) => selector === ':root[data-theme="light"]'));
    assert.deepEqual(rules.map((row) => row.value), [value]);
    assert.match(declarationFiles.get(rules[0]), /\/shell\/sidebar\.css$/);
  }
  assert.deepEqual(declarationsFor(".side .prow.is-on.busy .pr-ic", "--pr-orbit-display").map(({ value }) => value), ["block"]);
  assert.deepEqual(declarationsFor(".pr-orbit", "pointer-events").map(({ value }) => value), ["none"]);
});
