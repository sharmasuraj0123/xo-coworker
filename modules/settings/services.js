// @ts-check

// The services under GitHub in Settings › Connectors, in the page's order.

import { createDrive } from "./drives.js";
import { createMagicPath } from "./magicpath.js";
import { createVercel } from "./vercel.js";

/** @import { Connector, ConnectorOptions } from "./connectors-types" */

/** @param {ConnectorOptions} options */
export function createServices(options) {
  /** @type {Map<string, Connector>} */
  const services = new Map([
    ["vercel", createVercel(options)],
    ["magicpath", createMagicPath(options)],
    ["gdrive", createDrive("gdrive", options)],
    ["onedrive", createDrive("onedrive", options)],
  ]);
  return {
    html: () => [...services.values()].map((s) => s.html()).join(""),
    read: () => Promise.all([...services.values()].map((s) => s.read())),
    /** @param {string} who */
    get: (who) => services.get(who),
  };
}
