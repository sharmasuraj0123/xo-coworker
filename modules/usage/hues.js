// @ts-check

import { rtHue } from "../../core/services/runtimes.js";

/** Each chart series in its runtime's own colour, whatever its place in the chart. @param {string[]} names runtime ids, in series order */
export const huesStyle = (names) => names.map((name, i) => `--u-${i + 1}:${rtHue(name)}`).join(";");
