// @ts-check

/** The element a panel part drew inside `box`: always there, since the part drew it. @param {ParentNode} box @param {string} selector */
export function part(box, selector) {
  const found = box.querySelector(selector);
  return /** @type {HTMLElement} */ (found);
}
