// @ts-check

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { api, chatActivityApi } from "../../../core/platform/api.js";
import { projectSharingApi as sharing } from "../../../core/platform/project-sharing-response.js";
import { installCatalogSkill, installGithubSkills, previewSkills, readProjectSkills,
  readSkillCatalog } from "../../../core/platform/skills-response.js";

/** @type {{ paths: Record<string, string[]> }} */
const snapshot = JSON.parse(readFileSync(new URL("../../../core/platform/tests/fixtures/openapi-routes.json", import.meta.url), "utf8"));
const origin = "https://xo.test/";

const session = "sample-session";
const chat = "sample-chat";
const thread = "sample-thread";
const model = { model: "sample-model" };
const agent = "codex";
const signal = new AbortController().signal;
/** @type {import("../../../core/platform/skills-types.js").CatalogSkill} */
const skill = { name: "sample-skill", description: null, steps_total: 1, timeout_seconds: 300, scopes: ["global"], skills: [] };

/** @type {[method: string, template: string, path: string, call: () => Promise<unknown>][]} */
const routes = [
  ["GET", "/api/chat/sessions", "/api/chat/sessions", () => api.sessions({ role: "plain" })],
  ["GET", "/api/chat/sessions/{session_id}", `/api/chat/sessions/${session}`, () => api.session(session)],
  ["GET", "/api/messages/{session_id}", `/api/messages/${session}`, () => api.observedMessages(session, { offset: 0, limit: 5 })],
  ["POST", "/api/chat/prompt", "/api/chat/prompt", () => api.prompt({ text: "Hello" })],
  ["GET", "/api/chat/runtimes/{name}/models", `/api/chat/runtimes/${agent}/models`, () => api.models(agent)],
  ["GET", "/api/chat/router/models", "/api/chat/router/models", () => api.routerModels()],
  ["PATCH", "/api/chat/chats/{chat_id}", `/api/chat/chats/${chat}`, () => api.patchChat(chat, model)],
  ["PATCH", "/api/chat/chats/{chat_id}/threads/{ts}", `/api/chat/chats/${chat}/threads/${thread}`, () => api.patchThread(chat, thread, { intelligence: model })],
  ["POST", "/api/chat/chats/{chat_id}/threads/{ts}/continue", `/api/chat/chats/${chat}/threads/${thread}/continue`, () => api.continueThread(chat, thread, { agent })],
  ["GET", "/api/skills/catalog", "/api/skills/catalog", () => readSkillCatalog(signal)],
  ["POST", "/api/skills/install", "/api/skills/install", () => installCatalogSkill(skill, undefined, signal)],
  ["POST", "/api/skills/install", "/api/skills/install", () => installGithubSkills({ preview_id: "preview", skills: ["sample-skill"] }, signal)],
  ["GET", "/api/xo-projects/{project_id}/skills", "/api/xo-projects/sample%2Fproject/skills", () => readProjectSkills("sample/project", signal)],
  ["POST", "/api/skills/sources/preview", "/api/skills/sources/preview", () => previewSkills({ repo: "xo/example", ref: "main" }, signal)],
  ["GET", "/api/project-sharing/status", "/api/project-sharing/status", () => sharing.status(signal)],
  ["POST", "/api/project-sharing/check", "/api/project-sharing/check", () => sharing.check(signal)],
  ["GET", "/api/xo-projects/{project_id}/commits", "/api/xo-projects/sample/commits", () => sharing.commits("sample", signal)],
  ["GET", "/api/xo-projects/{project_id}/members", "/api/xo-projects/sample/members", () => sharing.members("sample", signal)],
  ["POST", "/api/xo-projects/{project_id}/share", "/api/xo-projects/sample/share", () => sharing.share("sample", "space-other", signal)],
  ["POST", "/api/xo-projects/{project_id}/revoke", "/api/xo-projects/sample/revoke", () => sharing.revoke("sample", "space-other", signal)],
  ["POST", "/api/xo-projects/{project_id}/apply", "/api/xo-projects/sample/apply", () => sharing.apply("sample", signal)],
  ["GET", "/api/xo-projects/{project_id}/removal", "/api/xo-projects/sample/removal", () => sharing.removal("sample", signal)],
  ["DELETE", "/api/xo-projects/{project_id}", "/api/xo-projects/sample", () => sharing.remove("sample", "sample", signal)],
  ["DELETE", "/api/chat/worktrees/{chat_id}/{thread_ts}", `/api/chat/worktrees/${chat}/${thread}`,
    () => chatActivityApi.removeWorktree(chat, thread, null, signal)],
];

for (const [method, template, path, request] of routes) {
  assert.ok(snapshot.paths[template]?.includes(method), `${method} ${template} is in OpenAPI`);
  /** @type {string[][]} */
  const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push([options?.method || "GET", new URL(String(url), origin).pathname]);
    return Response.json({}, { status: 404 });
  };
  await assert.rejects(request, { status: 404 });
  assert.deepEqual(requests, [[method, path]], `${method} ${path}`);
}
