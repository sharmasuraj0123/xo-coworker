import assert from "node:assert/strict";
import { test } from "node:test";
import { boot, fakeBackend, settle, until } from "../../../../tests/storm-harness.mjs";

const missing = { name: "opencode", health: { installed: false, usable: false, error: { code: "cli_missing" } } };
const ready = { name: "opencode", health: { installed: true, usable: true, logged_in: true } };
const claude = { name: "claude_code", default: true, health: { installed: true, usable: true, logged_in: true } };

test("a runtimes refresh asked for while a read is out reads again once it lands", async (t) => {
  let installed = false;
  /** @type {PromiseWithResolvers<void> | null} */
  let gate = null;
  const backend = fakeBackend({
    "GET /chat/runtimes": async () => {
      const said = installed;            // what the server knew when the read reached it
      if (gate) await gate.promise;
      return { runtimes: [claude, said ? ready : missing] };
    },
  });
  const { world } = await boot(backend);
  t.after(world.dispose);
  const reads = () => backend.count("GET", "/chat/runtimes");
  const before = reads();
  // a read is out (Settings' own refresh, the boot read, a pool's) and the server answers it as before the install
  gate = Promise.withResolvers();
  void world.act.loadRuntimes();
  await until(() => reads() === before + 1);
  // the install lands meanwhile: the job's end and the server's runtimes.changed ask for the runtimes again
  installed = true;
  backend.push("runtimes.changed", { seq: 2, data: { runtime: "opencode" } }, 2);
  await settle();
  void world.act.loadRuntimes();
  gate.resolve();
  gate = null;
  await settle();
  assert.equal(reads(), before + 2, "the two asks share one read after the one that was out");
  const opencode = (world.state.runtimes || []).find((r) => r.name === "opencode");
  assert.equal(opencode?.health?.installed, true, "OpenCode shows as installed without a page refresh");
});
