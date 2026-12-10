// @ts-check

// Routes a connector row's button ("who:action") and form ("who:form") to that connector.

/** @import { ConnectorControls } from "./connectors-types" */

/** @param {string | null} key */
function split(key) {
  const at = (key || "").indexOf(":");
  return key && at > 0 ? { who: key.slice(0, at), what: key.slice(at + 1) } : null;
}

/** @param {ConnectorControls} options */
export function wireConnectors({ scope, box, find }) {
  const root = /** @type {HTMLElement} */ (document.querySelector("#settings"));
  scope.listen(root, "click", (e) => {
    if (!(e.target instanceof Element)) return;
    const b = e.target.closest("[data-conn]");
    if (!b || !box()?.contains(b)) return;
    if (b.getAttribute("aria-disabled") === "true") { e.preventDefault(); return; }
    const key = split(b.getAttribute("data-conn"));
    if (key) find(key.who)?.act(key.what, b);
  });
  scope.listen(root, "submit", (e) => {
    const form = e.target;
    if (!(form instanceof Element) || !form.matches("form[data-conn-form]") || !box()?.contains(form)) return;
    e.preventDefault();
    if (form.querySelector('[type="submit"][aria-disabled="true"]')) return;
    const key = split(form.getAttribute("data-conn-form"));
    const input = /** @type {HTMLInputElement | null} */ (form.querySelector('input[name="value"]'));
    if (key && input) find(key.who)?.submit(key.what, input.value.trim());
  });
}
