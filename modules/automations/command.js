// @ts-check

// A command job's words: its command as one line, its time limit and how long a run took.

/** What XO Space refuses in a command line: it runs the program itself, without a shell. */
export const SHELL_OPS = ["&&", "||", "|", ";", ">", "<", "`", "$(", "\n"];

export const UNITS = /** @type {const} */ ({ seconds: 1, minutes: 60, hours: 3600 });

const PLAIN = /^[A-Za-z0-9_@%+=:,./~-]+$/;

/** The command's words as a line XO Space splits back into the same words. @param {string[]} argv */
export const lineOf = (argv) => argv.map((arg) => PLAIN.test(arg) ? arg : `'${arg.replaceAll("'", `'"'"'`)}'`).join(" ");

/** A line's words, split as XO Space splits it (POSIX quoting), or null when a quote isn't closed. @param {string} line */
export function splitLine(line) {
  /** @type {string[]} */
  const words = [];
  let word = "", has = false, quote = "";
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote === "'") { if (c === "'") quote = ""; else word += c; continue; }
    if (quote === '"') {
      if (c === '"') quote = "";
      else if (c === "\\" && i + 1 < line.length && '\\"$`\n'.includes(line[i + 1])) word += line[++i];
      else word += c;
      continue;
    }
    if (c === "'" || c === '"') { quote = c; has = true; }
    else if (c === "\\") { if (i + 1 >= line.length) return null; word += line[++i]; has = true; }
    else if (/\s/.test(c)) { if (has) words.push(word); word = ""; has = false; }
    else { word += c; has = true; }
  }
  if (quote) return null;
  if (has) words.push(word);
  return words;
}

/** A time limit in the largest unit it fills whole. @param {number} seconds @returns {{ limit: string, unit: keyof typeof UNITS }} */
export function limitOf(seconds) {
  const unit = seconds % UNITS.hours === 0 ? "hours" : seconds % UNITS.minutes === 0 ? "minutes" : "seconds";
  return { limit: String(seconds / UNITS[unit]), unit };
}

/** "4 s", "2 min", "1 h 5 min". @param {number} seconds */
export function durationWords(seconds) {
  if (seconds < 59.5) return `${seconds < 1 ? "<1" : Math.round(seconds)} s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest ? ` ${rest} min` : ""}`;
}
