// @ts-check
import assert from "node:assert/strict";
import { test } from "node:test";
import { dom, same } from "../../../tests/lib/dom.mjs";

test("a select moves one active choice under the pointer and skips disabled choices", async () => {
  const { window, document } = await dom("<main></main>");
  const observed = new Set();
  Object.assign(globalThis, {
    customElements: window.customElements,
    MutationObserver: class {
      observe() { observed.add(this); }
      disconnect() { observed.delete(this); }
      takeRecords() { return []; }
    },
    getComputedStyle: window.getComputedStyle,
    innerHeight: 844,
    innerWidth: 1440,
    removeEventListener: window.removeEventListener.bind(window),
  });
  const { defineXoSelect } = await import("../components/xo-select.js");
  defineXoSelect();
  const select = document.createElement("xo-select");
  select.innerHTML = '<option value="a">Alpha</option><option value="b" disabled>Bravo</option><option value="c">Charlie</option>';
  Object.defineProperty(select.querySelector("[disabled]"), "disabled", { value: true });
  document.querySelector("main").append(select);
  const button = select.querySelector("button");
  const label = button.querySelector(".dd-v");
  const labelText = label.firstChild;
  select.value = "a";
  assert.ok(labelText, "the selected option supplies the label");
  assert.ok(label.firstChild === labelText, "repainting the same choice leaves the observed label text alone");
  button.focus();
  button.click();
  const rows = [...select.querySelectorAll(".dd-row")];
  assert.equal(rows.length, 3);
  const pointing = (index) => rows[index].dispatchEvent(new window.Event("pointermove", { bubbles: true }));
  const current = () => rows.filter((row) => row.classList.contains("is-cur")).map((row) => row.id);
  pointing(1);
  assert.deepEqual(current(), [rows[0].id], "a disabled row cannot take the active position");
  pointing(2);
  assert.deepEqual(current(), [rows[2].id]);
  assert.equal(button.getAttribute("aria-activedescendant"), rows[2].id);
  same(document.activeElement, button);
  const enter = new window.Event("keydown", { bubbles: true, cancelable: true });
  enter.key = "Enter";
  button.dispatchEvent(enter);
  assert.equal(select.value, "c");
  assert.equal(observed.size, 1);
  const menu = select.querySelector('[role="listbox"]');
  button.click();
  window.dispatchEvent(new window.Event("resize"));
  assert.equal(button.getAttribute("aria-expanded"), "false");
  menu.dispatchEvent(new window.Event("animationend"));
  assert.equal(menu.hidden, true);
  button.click();
  select.remove();
  assert.equal(observed.size, 0);
  assert.equal(menu.hidden, true);
  document.querySelector("main").append(select);
  assert.equal(observed.size, 1);
  same(select.querySelector("button"), button);
  assert.equal(select.value, "c");
  select.remove();
  assert.equal(observed.size, 0);
});
