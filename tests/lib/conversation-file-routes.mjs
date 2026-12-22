import assert from "node:assert/strict";

export const projectChanges = {
  project_id: "demo", root: "/demo", worktree: null, base_ref: null, base_commit: null, head_commit: null,
  base_source: "head", computed_at: "2026-11-23T12:00:00Z", truncated: false, total_files: 1,
  files: [{ path: "notes.md", status: "modified", binary: false, version: null, patch: null, additions: 1, deletions: 0 }],
};

export async function checkConversationFileRoutes(press, flushFrames, key, createFile) {
  press('#projects [data-go="p:demo"]');
  await new Promise(setImmediate);
  flushFrames();
  const chip = document.createElement("button");
  chip.className = "tb-cf";
  chip.dataset.file = "notes.md";
  chip.id = "route-test-chip";
  document.querySelector("#column").append(chip);
  press("#route-test-chip");
  flushFrames();
  const selected = document.querySelector('#stage [data-cx="notes.md"][aria-selected="true"]');
  assert.ok(selected, "the Changes row wins over the generic shared-file route");
  key("p", { metaKey: true });
  await new Promise(setImmediate);
  const list = document.querySelector("#qo-list");
  assert.match(list.textContent, /notes\.md/);
  createFile("added.md");
  await new Promise(setImmediate);
  assert.match(list.textContent, /added\.md/, "disk events refresh the open file list");
  const input = document.querySelector("#qo-q");
  input.value = "added.md:12";
  input.dispatchEvent(new window.Event("input", { bubbles: true }));
  press("#qo-list [data-i]");
  assert.ok(document.querySelector("#qo").hidden);
  assert.match(document.querySelector("#viewer").textContent, /added\.md/);
  chip.remove();
  press("#nv-inbox");
}
