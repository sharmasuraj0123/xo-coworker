// Shells browser cases against the local shell fixture.
// node tests/browser/shells.test.cjs [name-regex]
"use strict";
const assert = require("assert/strict");
let W;
try { W = require("../../e2e/worlds/shells.cjs"); } catch (e) { console.error(`not run: ${e.message.split("\n")[0]}`); process.exit(2); }

let env, WIDTH = 1440, THEME = "dark", MOTION = "reduce", passed = 0, failed = 0;
const tests = [];
const t = (name, fn) => tests.push({ name, fn });
const open = (o = {}) => W.open(env.browser, env.base, { width: WIDTH, height: WIDTH > 760 ? 900 : 844, theme: THEME, motion: MOTION, ...o });
async function done(page) {
  const drops = await page.evaluate(() => window.__focusDrops);
  const errs = page.errors; await page.context().close();
  assert.ok(Array.isArray(drops), "the BODY-drop check is installed (window.__focusDrops)");
  assert.deepEqual(errs, [], "page errors");
  assert.deepEqual(drops, [], "focus fell to the page: its control was removed or hidden (the main build's check)");
}
const live = (page) => page.locator("#live").innerText();

// ── Shells ──
t("SH08/SH09/SH20/SH22/SH33: Minimise keeps focus on its button; Hide goes to the work; Show every shell and a refused New shell keep focus", async () => {
  // the dock as a reload finds it: open on the list, filtered to the project
  const page = await open({ terms: "some", createFail: "Fixture: too many shells", shellsSession: { tabs: [], active: "list", open: true, filter: "demo" } });
  await page.waitForSelector("[data-sh-filter]");
  await page.locator("[data-sh-filter]").focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => document.activeElement.hasAttribute("data-sh-new")), true, "Show every shell → New shell");
  await page.keyboard.press("Enter"); // New shell, refused
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => document.activeElement.hasAttribute("data-sh-new")), true, "refused: still on New shell");
  if (WIDTH > 760) {
    await page.locator("[data-sh-min]").focus();
    await page.keyboard.press("Enter");
    assert.equal(await page.evaluate(() => document.activeElement.hasAttribute("data-sh-min")), true, "minimised: focus on Show");
    await page.keyboard.press("Enter");
    assert.equal(await page.evaluate(() => document.activeElement.hasAttribute("data-sh-min")), true, "shown again: still there");
  }
  await page.locator("[data-sh-hide]").focus();
  await page.keyboard.press("Enter");
  // put away on Home: Home itself (the page's work), drawn and focused
  assert.deepEqual(await page.evaluate(() => ({ id: document.activeElement.id, drawn: document.activeElement.getClientRects().length > 0 })), { id: "home", drawn: true });
  await done(page);
});

t("SH31: Retry now hands focus to the shell", async () => {
  let drops = 0;
  const page = await dock({ ws: (ws) => { if (drops++ < 1) { ws.close({ code: 1011, reason: "" }); return false; } } });
  await page.locator('[data-sh-open="sh_1"]').click();
  await page.waitForSelector(".shd-note [data-sh-retry]", { timeout: 9000 });
  await page.locator(".shd-note [data-sh-retry]").focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(400);
  assert.ok(await page.evaluate(() => !!document.activeElement.closest("#shd .xterm")), "focus in the shell");
  await done(page);
});

const { ringClips } = require("./harness.cjs");
t("RINGCLIP C076: no clipping box cuts a focused control's ring: the Shells dock", async () => {
  const cuts = [], counts = [], small = [];
  const wraps = [];
  const sweep = async (page, where) => { const r = await ringClips(page, where); counts.push(`${where} ${r.n}`); cuts.push(...r.cut); small.push(...r.floor); wraps.push(...r.wrapped); };
  const page = await dock();
  await page.keyboard.press("Shift");
  await attach(page);
  await sweep(page, "the Shells dock");
  console.log(`  RINGCLIP read ${counts.join(", ")}`);
  if (small.length) console.log(`  RINGCLIP under the floor (not this case's verdict): ${small.join("; ")}`);
  assert.deepEqual(cuts, [], `rings cut by a clipping box:\n  ${cuts.join("\n  ")}`);
  assert.deepEqual(wraps, [], `a button's label on two lines (S045's ruling: one line):\n  ${wraps.join("\n  ")}`);
  await done(page);
});

// ── Shells ──
// the sidebar's Shells: on a phone, from the drawer the menu button opens (it steps aside for the sheet)
const dock = async (o = {}) => {
  const page = await open({ terms: "some", ...o });
  if (WIDTH <= 760) { await page.locator("#pb-menu:visible, #top-menu:visible").first().click(); await page.waitForTimeout(350); }
  await page.locator("#nv-shells").click();
  await page.waitForSelector(".shl-head");
  return page;
};
const attach = async (page, id = "sh_1") => { await page.locator(`[data-sh-open="${id}"]`).click(); await page.waitForSelector(`.shd-term[data-pane="${id}"] .xterm`); await page.waitForTimeout(300); };

t("SH27: a detached shell's dot is never blue, in either theme (no blue dots)", async () => {
  const page = await dock();
  const dots = await page.evaluate(() => [...document.querySelectorAll(".shl-row .shd-dot, .shd-tab .shd-dot")].map((d) => { const c = getComputedStyle(d).backgroundColor.match(/[\d.]+/g)?.map(Number) || [0, 0, 0, 0]; const k = /^color\(/.test(getComputedStyle(d).backgroundColor) ? 255 : 1; const [r, g, b, a = 1] = c; return { cls: d.className, blue: a > 0 && b * k - Math.max(r, g) * k > 30 }; }));
  assert.ok(dots.some((d) => /d-away/.test(d.cls)), "a detached shell's dot is drawn");
  assert.deepEqual(dots.filter((d) => d.blue).map((d) => d.cls), [], "no blue dot");
  await done(page);
});

t("SH01: the sidebar's Shells shows the dock and says so", async () => {
  const page = await dock();
  assert.equal(await page.locator("#nv-shells").getAttribute("aria-pressed"), "true");
  assert.match(await page.locator("#nv-shells").getAttribute("aria-label"), /Shells, 3 running/);
  await done(page);
});

t("SH07: Close shell says so at every width (on a phone: × Close, with ↓ alone beside it)", async () => {
  const page = await dock();
  await attach(page, "sh_1");
  const words = (await page.locator('.shd-acts [data-sh-close="sh_1"]').innerText()).trim();
  assert.equal(words, WIDTH > 760 ? "Close shell" : "Close");
  assert.equal(await page.locator(".shd-acts [data-sh-min]").isVisible(), WIDTH > 760, "a phone has one way to put it away");
  await done(page);
});

t("SH04: ← → move between tabs, Home and End go to the ends", async () => {
  const page = await dock();
  await attach(page, "sh_1");
  await page.locator('[data-sh-tab="list"]').click();
  await attach(page, "sh_2");
  await page.locator('[data-sh-tab="list"]').focus();
  await page.keyboard.press("End");
  assert.equal(await focused(page), "sh_2");
  await page.keyboard.press("Home");
  assert.equal(await focused(page), "list");
  await page.keyboard.press("ArrowRight");
  assert.equal(await focused(page), "sh_1");
  await done(page);
});

t("SH06: a shell is renamed in its tab: Enter keeps, Esc cancels, a refusal keeps what was typed in the field", async () => {
  const W2 = {};
  const page = await dock({ api: (r, m, p, answer) => (W2.fail && m === "PATCH" ? answer({ detail: { code: "unavailable", message: "Fixture offline" } }, 503) : undefined) });
  await attach(page, "sh_1");
  await page.locator('.shd-acts [data-sh-rename="sh_1"]').click();
  const inTab = await page.evaluate(() => !!document.activeElement.closest(".shd-tabw.is-edit") && document.activeElement.value);
  assert.equal(inTab, "demo", "the field is the tab, holding its name");
  await page.keyboard.type("api");
  await page.keyboard.press("Escape");
  assert.equal((await page.locator('[data-sh-tab="sh_1"]').innerText()).trim(), "demo", "Esc cancels");
  await page.locator('.shd-acts [data-sh-rename="sh_1"]').click();
  await page.keyboard.type("api");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelector('[data-sh-tab="sh_1"]')?.innerText.trim() === "api");
  assert.equal(await focused(page), "sh_1", "focus back on the tab");
  W2.fail = true;
  await page.locator('.shd-acts [data-sh-rename="sh_1"]').click();
  await page.keyboard.type("web");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(400);
  // refused: the field is back, holding what was typed, focused; nothing typed is lost
  assert.equal(await page.evaluate(() => document.activeElement?.dataset.shName && document.activeElement.value), "web");
  assert.match(await live(page), /Couldn't rename the shell/);
  await page.keyboard.press("Escape");
  assert.equal((await page.locator('[data-sh-tab="sh_1"]').innerText()).trim(), "api", "Esc keeps the old name");
  await done(page);
});

t("SH25/SH26: Close on a busy row asks in that row; Esc keeps it and goes back to Close; Close shell closes", async () => {
  const page = await dock();
  await page.locator('.shl-row [data-sh-close="sh_1"]').click();
  await page.waitForSelector(".shl-row.is-asking");
  assert.equal(await page.locator(".shd-confirm").isHidden(), true, "not at the dock's top");
  assert.match(await page.locator(".shl-row.is-asking").innerText(), /npm is running in it/);
  assert.equal(await page.evaluate(() => document.activeElement.hasAttribute("data-sh-no") && !!document.activeElement.closest(".shl-row")), true, "Keep it is focused, in the row");
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".shl-row.is-asking").count(), 0);
  assert.equal(await focused(page), "sh_1", "back on the row's Close");
  await page.locator('.shl-row [data-sh-close="sh_1"]').click();
  await page.locator(".shl-row [data-sh-yes]").focus();
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => !document.querySelector('.shl-row [data-sh-close="sh_1"]'));
  assert.deepEqual(page.W.closed, ["sh_1"]);
  assert.equal(await focused(page), "sh_2", "focus on the × of the row that took its place");
  await done(page);
});

t("SH07/SH26: the bar's Close asks every time (Keep it, then Close again: the question is whole, not empty)", async () => {
  const page = await dock();
  await attach(page, "sh_1"); // npm runs in it: Close asks
  for (let i = 0; i < 2; i++) {
    await page.locator('.shd-acts [data-sh-close="sh_1"]').click();
    await page.waitForSelector(".shd-confirm:not([hidden])");
    assert.match(await page.locator(".shd-confirm").innerText(), /npm is running in demo/, `asked whole, time ${i + 1}`);
    assert.equal(await page.evaluate(() => document.activeElement.hasAttribute("data-sh-no")), true, "Keep it focused");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(150);
    assert.equal(await page.locator(".shd-confirm").isHidden(), true);
    assert.equal(await focused(page), "sh_1", "back on Close shell");
  }
  assert.deepEqual(page.W.closed, []);
  await done(page);
});

t("SH07/SH25: a refused close keeps the shell: its tab, its socket, its row; focus back on Close", async () => {
  const page = await dock({ closeFail: "Fixture offline" });
  await attach(page, "sh_2"); // bash: closes without asking
  await page.locator('.shd-acts [data-sh-close="sh_2"]').focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(500);
  assert.deepEqual(page.W.closed, []);
  assert.equal(await page.locator('.shd-term[data-pane="sh_2"]:not(.is-ended) .xterm').count(), 1, "the tab and its terminal stay");
  assert.equal(await page.locator('[data-sh-tab="sh_2"]').count(), 1);
  assert.equal(await focused(page), "sh_2", "focus back on Close shell");
  assert.match(await live(page), /Couldn't close .*still running/);
  await page.locator('[data-sh-tab="list"]').click();
  assert.equal(await page.locator('.shl-row [data-sh-close="sh_2"]').count(), 1, "its row stays");
  await done(page);
});

t("SH21/SH08/SH09: Close all detached asks and answers; minimise, show and hide keep focus off the page", async () => {
  const page = await dock();
  await page.locator("[data-sh-closedet]").focus();
  await page.keyboard.press("Enter");
  await page.waitForSelector(".shd-confirm:not([hidden])");
  assert.match(await page.locator(".shd-confirm").innerText(), /Close 3 detached shells\?/);
  await page.keyboard.press("Escape");
  assert.equal(await page.evaluate(() => document.activeElement.hasAttribute("data-sh-closedet")), true, "Esc: back on Close all detached");
  await page.keyboard.press("Enter");
  await page.locator(".shd-confirm [data-sh-yes]").focus();
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelectorAll(".shl-row:not(.is-ended)").length === 0);
  assert.equal(page.W.closed.length, 3);
  assert.ok(await page.evaluate(() => document.querySelector("#shd").contains(document.activeElement)), "focus stays in the dock");
  if (WIDTH > 760) {
    await page.locator("[data-sh-min]").focus();
    await page.keyboard.press("Enter");
    assert.equal(await page.evaluate(() => document.querySelector("#shd").classList.contains("is-min")), true);
    await page.locator("[data-sh-min]").focus();
    await page.keyboard.press("Enter");
    assert.equal(await page.evaluate(() => document.querySelector("#shd").classList.contains("is-min")), false);
  }
  if (WIDTH <= 760) await page.locator("#pb-menu:visible, #top-menu:visible").first().click();
  await page.locator('#side [data-go="p:demo"]').click();
  await page.waitForTimeout(300);
  await page.locator("[data-sh-hide]").focus();
  await page.keyboard.press("Enter");
  assert.equal(await page.locator("#shd").isHidden(), true);
  // put away on a project: its conversation, drawn and focused
  assert.deepEqual(await page.evaluate(() => ({ id: document.activeElement.id, drawn: document.activeElement.getClientRects().length > 0 })), { id: "scroller", drawn: true });
  await done(page);
});

t("SH20: New shell waits for the backend: one shell per press", async () => {
  let release;
  const page = await dock({ terms: "none", api: async (r, m, p) => { if (p === "/api/terminal/sessions" && m === "POST" && !release) { await new Promise((ok) => (release = ok)); } return undefined; } });
  await page.locator("[data-sh-new]").click();
  await page.waitForFunction(() => document.querySelector("[data-sh-new]")?.getAttribute("aria-disabled") === "true");
  assert.match(await page.locator("[data-sh-new]").innerText(), /Opening…/);
  await page.locator("[data-sh-new]").click({ force: true });
  release();
  await page.waitForSelector(".shd-term .xterm");
  await page.waitForTimeout(300);
  assert.equal(page.W.terms.length, 1, "one shell");
  await done(page);
});

t("SH31: reconnecting counts its seconds down", async () => {
  const page = await dock({ ws: (ws) => { ws.close({ code: 1011, reason: "" }); return false; } });
  await page.locator('[data-sh-open="sh_1"]').click();
  const first = await page.waitForFunction(() => { const n = document.querySelector(".shd-note [data-left]"); return n && +n.textContent >= 3 ? +n.textContent : 0; }, null, { timeout: 12000 });
  const a = await first.jsonValue();
  await page.waitForTimeout(1100);
  const b = await page.evaluate(() => +(document.querySelector(".shd-note [data-left]")?.textContent || 0));
  assert.ok(b < a, `counts down: ${a} → ${b}`);
  await done(page);
});

t("SH32: an ended shell says so, offers Close tab, and its cursor goes", async () => {
  const page = await dock({ ws: (ws) => { ws.onMessage((m) => { if (typeof m === "string" && JSON.parse(m).type === "auth") { ws.send(JSON.stringify({ type: "ready", terminal: {} })); ws.send(Buffer.from("$ exit\r\n")); ws.send(JSON.stringify({ type: "exit", code: 0 })); setTimeout(() => ws.close({ code: 1000, reason: "exited" }), 100); } }); return false; } });
  await page.locator('[data-sh-open="sh_1"]').click();
  await page.waitForSelector(".shd-term.is-ended");
  assert.match(await page.locator(".shd-note").innerText(), /This shell exited\./);
  await page.waitForTimeout(200);
  assert.equal(await page.locator("#shd .xterm-rows .xterm-cursor").count(), 0, "no cursor in an ended shell");
  await page.locator('.shd-note [data-sh-detach]').click();
  assert.equal(await page.locator(".shd-term").count(), 0);
  await done(page);
});

for (const mode of ["ok", "deny"]) {
  t(`SH30: Ctrl+Shift+C in a shell is truthful (${mode === "ok" ? "allowed" : "refused"})`, async () => {
    const page = await dock({ clip: mode });
    if (mode === "deny") await page.evaluate(() => { document.execCommand = () => false; });
    await attach(page, "sh_1");
    const box = await page.locator('.shd-term[data-pane="sh_1"] .xterm-screen').boundingBox();
    await page.mouse.move(box.x + 4, box.y + 6);
    await page.mouse.down();
    await page.mouse.move(box.x + 200, box.y + 6, { steps: 6 });
    await page.mouse.up();
    await page.keyboard.press("Control+Shift+C");
    await page.waitForTimeout(250);
    const clip = await page.evaluate(() => window.__clip);
    if (mode === "ok") { assert.equal(clip.length, 1); assert.match(clip[0], /replayed/); assert.match(await live(page), /Copied the selection/); }
    else { assert.deepEqual(clip, []); assert.match(await live(page), /Couldn't copy/); assert.ok(await page.evaluate(() => !!document.activeElement.closest("#shd .xterm")), "focus stays in the shell"); }
    await done(page);
  });
}

(async () => {
  try { env = await W.start(); }
  catch (e) { console.error(`not run: Chromium didn't start (${e.message.split("\n")[0]})`); process.exit(2); }
  const only = process.argv[2] ? new RegExp(process.argv[2]) : null;
  // every width in both themes and both motion settings: 1440 dark reduced, 1440 light full motion, 390 dark full
  // motion, 390 light reduced (a case that names its own theme keeps it)
  const MATRIX = [[1440, "dark", "reduce"], [1440, "light", "no-preference"], [390, "dark", "no-preference"], [390, "light", "reduce"]];
  for (const [width, theme, motion] of MATRIX) {
    WIDTH = width; THEME = theme; MOTION = motion;
    for (const { name, fn } of tests) {
      if (only && !only.test(name)) continue;
      const label = `${name} [${width} ${theme} ${motion === "reduce" ? "reduced" : "motion"}]`;
      try { await fn(); passed++; console.log("  ok  " + label); }
      catch (e) { failed++; console.error("  FAIL " + label + "\n" + (e.stack || e)); }
    }
  }
  await env.close();
  console.log(`${passed} passed${failed ? `, ${failed} failed` : ""}`);
  process.exitCode = failed ? 1 : 0;
})();
const focused = (page) => page.evaluate(() => {
  const a = document.activeElement;
  return a ? (a.dataset.shName || a.dataset.shTab || a.dataset.shClose || a.dataset.shRename || a.getAttribute("role") || a.tagName) : null;
});
