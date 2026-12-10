import { openSync } from "node:fs"; const require_fd = () => openSync("/tmp/mock/chrome.err", "w");
// usage: node shot.mjs <url> <out.png> <inject.js|-> [w] [h] [theme]
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
const [url, out, injectPath, w = "1440", h = "900"] = process.argv.slice(2);
const bin = process.env.HOME + "/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell";
const prof = mkdtempSync("/tmp/mock/prof-");
const port = 9333;
const ch = spawn(bin, [`--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", "--js-flags=--max-old-space-size=512", "--renderer-process-limit=1", `--window-size=${w},${h}`, "about:blank"], { detached: true, stdio: ["ignore", "ignore", require_fd()], env: { ...process.env, LD_LIBRARY_PATH: "/tmp/mock/lib" } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws;
for (let i = 0; i < 50; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find((t) => t.type === "page"); if (p) { ws = p.webSocketDebuggerUrl; break; } } catch {} await sleep(200); }
const sock = new WebSocket(ws); await new Promise((r) => sock.onopen = r);
let id = 0; const pend = new Map();
sock.onclose = () => { console.error("ws closed"); try { process.kill(-ch.pid, "SIGKILL"); } catch {} process.exit(3); };
sock.onmessage = (m) => { const d = JSON.parse(m.data); if (d.method === "Inspector.targetCrashed") { console.error("crashed"); } if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); sock.send(JSON.stringify({ id: i, method, params })); });
await send("Emulation.setDeviceMetricsOverride", { width: +w, height: +h, deviceScaleFactor: 2, mobile: false });
if (process.env.THEME) await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: process.env.THEME }] });
await send("Page.enable"); await send("Runtime.enable");
await send("Page.navigate", { url }); await sleep(+(process.env.WAIT || 4000));
if (injectPath !== "-") {
  const r = await send("Runtime.evaluate", { expression: readFileSync(injectPath, "utf8"), awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) console.error("inject error", JSON.stringify(r.result.exceptionDetails).slice(0, 800)); else { const v = r.result?.result?.value ?? null; if (process.env.DUMP) writeFileSync(process.env.DUMP, JSON.stringify(v, null, 1)); console.log("inject:", JSON.stringify(v).slice(0, 300)); };
  await sleep(800);
}
const s = await send("Page.captureScreenshot", { format: "png" });
writeFileSync(out, Buffer.from(s.result.data, "base64"));
try { process.kill(-ch.pid, "SIGKILL"); } catch {} process.exit(0);
