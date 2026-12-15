import assert from "node:assert/strict";
import { dom } from "../../../tests/lib/dom.mjs";
import { modelServerHtml } from "../model-server-view.js";

const { document } = await dom("<div id=root></div>");
const root = document.querySelector("#root");
const ollama = { base_url: "http://127.0.0.1:11434/v1", kind: "ollama", title: "Ollama" };
const lmstudio = { base_url: "http://127.0.0.1:1234/v1", kind: "lmstudio", title: "LM Studio" };
const saved = [{ ...ollama, name: "ollama-11434", provider_id: "xo-ollama-11434", key_env: "", has_key: false, models: [] }];
root.innerHTML = modelServerHtml({ runtimeName: "OpenCode", saved, found: [lmstudio], statuses: new Map(), checked: null, tried: null, selected: "",
  listError: "", statusError: "", actionError: "", errorRow: "", busy: "", busyRow: "", reading: false, confirming: "" });

const head = (title) => [...root.querySelectorAll(".rt-hd")].find((hd) => hd.querySelector("b")?.textContent === title);
const mark = head("Ollama")?.querySelector(".agm.agm-ollama");
assert.ok(!!mark, "Ollama's card draws its mark beside the name, like a runtime card");
assert.equal(mark.getAttribute("aria-hidden"), "true", "the name beside it already says Ollama");
assert.ok(!!head("LM Studio") && !head("LM Studio").querySelector(".agm"), "a kind without a mark shows its name alone");
