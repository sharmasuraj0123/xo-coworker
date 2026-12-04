// @ts-check
import { ApiError } from "../../core/platform/http.js";
import { installCatalogSkill, installGithubSkills, previewSkills, readProjectSkills,
  readSkillCatalog } from "../../core/platform/skills-response.js";
import { skillInstallHtml } from "./project-skills-install-view.js";
import { projectSkillsHtml } from "./project-skills-view.js";

/** @import { CatalogInstall, GithubInstall, ProjectSkills } from "../../core/platform/skills-types.js" */

/** @import { SkillFormEvents, SkillInstallView } from "./project-settings-types.js" */

/** @typedef {ReturnType<typeof import("../../core/kernel/scope.js").createScope>} Scope */

/** @param {unknown} error */
const errorText = (error) => error instanceof Error ? error.message : "XO couldn't finish the request.";

/** @returns {SkillInstallView} */
function blankForm() {
  return { mode: "catalog", catalog: null, entry: null, preview: null, selected: new Set(), scope: "project",
    repo: "", ref: "", reading: false, busy: false, error: "", code: "" };
}

/** @param {HTMLElement} root @param {string} selector */
function focusSkill(root, selector) {
  const target = root.querySelector(selector) || root.querySelector("#ps-title");
  if (target instanceof HTMLElement) target.focus({ preventScroll: true });
}

/** @param {Scope} scope @param {HTMLElement} root @param {() => void} changed */
export function createProjectSkills(scope, root, changed) {
  /** @type {string | null} */ let project = null;

  /** @type {ProjectSkills | null} */ let data = null;

  /** @type {SkillInstallView | null} */ let form = null;

  /** @type {CatalogInstall | GithubInstall | null} */ let result = null;

  const reads = /** @type {{list: AbortController | null, form: AbortController | null}} */ ({ list: null, form: null });
  const focus = focusSkill.bind(null, root);
  const openDetails = new Set();
  let error = "", loading = false, busy = false;

  const stopFormRead = () => { reads.form?.abort(); reads.form = null; };
  function stop() {
    reads.list?.abort(); reads.list = null;
    stopFormRead();
    project = null; data = null; form = null; result = null;
    error = ""; loading = false; openDetails.clear();
  }
  scope.effect(() => stop);

  async function refresh() {
    if (!project) return;
    reads.list?.abort();
    const { signal } = (reads.list = new AbortController());
    loading = true; error = ""; changed();
    try {
      const answer = await readProjectSkills(project, signal);
      if (!signal.aborted) data = answer;
    } catch (err) {
      if (!signal.aborted) error = errorText(err);
    } finally {
      if (!signal.aborted) { reads.list = null; loading = false; changed(); }
    }
  }

  /** @param {SkillInstallView} view @param {(signal: AbortSignal) => Promise<void>} read @param {string} [focusAfter] */
  async function readForm(view, read, focusAfter) {
    stopFormRead();
    const { signal } = (reads.form = new AbortController());
    view.reading = true; view.error = ""; changed();
    try {
      await read(signal);
    } catch (err) {
      if (!signal.aborted) view.error = errorText(err);
    } finally {
      if (!signal.aborted) {
        reads.form = null; view.reading = false; changed();
        if (focusAfter) focus(view.error ? "[data-skill-repo]" : focusAfter);
      }
    }
  }

  /** @param {SkillInstallView} view */
  function catalog(view) {
    view.mode = "catalog";
    if (view.catalog) { stopFormRead(); view.reading = false; view.error = ""; changed(); return; }
    void readForm(view, async (signal) => { view.catalog = await readSkillCatalog(signal); });
  }

  /** @param {SkillInstallView} view */
  function preview(view) {
    const repo = view.repo.trim(), ref = view.ref.trim();
    if (!repo || view.reading || view.busy) return;
    void readForm(view, async (signal) => {
      view.preview = await previewSkills({ repo, ...(ref ? { ref } : {}) }, signal);
      view.selected.clear(); view.code = "";
    }, "[data-skill-choice]");
  }

  /** @param {SkillInstallView} view @param {boolean} replace */
  async function install(view, replace) {
    if (!project || busy || view.reading || view.code === "preview_expired" || (view.code === "skill_exists" && !replace)) return;
    const entry = view.entry, previewed = view.preview;
    const selection = previewed && view.selected.size ? { preview_id: previewed.preview_id, skills: [...view.selected] } : null;
    const origin = project, destination = view.scope === "project" ? origin : undefined;
    const write = entry ? () => installCatalogSkill(entry, destination, scope.signal) : selection &&
      (() => installGithubSkills({ ...selection, project: destination, ...(replace ? { replace: true } : {}) }, scope.signal));
    if (!write) return;
    view.busy = busy = true; view.error = ""; view.code = ""; result = null; changed();
    const { signal } = scope;
    try {
      const answer = await write();
      if (project === origin) { form = null; result = answer; }
      if (project && (project === origin || destination === undefined)) void refresh();
    } catch (err) {
      if (!signal.aborted) {
        view.error = errorText(err);
        view.code = err instanceof ApiError ? err.code : "";
      }
    } finally {
      view.busy = busy = false;
      if (project && !signal.aborted) {
        changed();
        if (project === origin) {
          if (view.code === "skill_exists") focus('[data-skill-action="replace"]');
          else if (view.code === "preview_expired") focus('[data-skill-action="preview-again"]');
          else focus(form ? '[data-skill-action="install"]' : '[data-skill-action="add"]');
        }
      }
    }
  }

  function back() {
    if (!form || form.busy) return;
    stopFormRead();
    const { entry, preview: previewed } = form;
    if (entry || previewed) {
      Object.assign(form, { entry: null, preview: null, reading: false, error: "", code: "" });
      changed(); focus(entry ? "[data-skill-catalog]" : "[data-skill-repo]");
    } else {
      form = null; changed(); focus('[data-skill-action="add"]');
    }
  }

  scope.listen(root, "click", (event) => {
    if (!project || !(event.target instanceof Element)) return;
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    const action = button.getAttribute("data-skill-action");
    if (action === "refresh") { void refresh(); return; }
    if (action === "add" && !busy) { catalog(form = blankForm()); focus("#ps-title"); return; }
    if (!form || busy) return;
    if (action === "back") back();
    else if (action === "catalog") catalog(form);
    else if (action === "github") {
      stopFormRead();
      Object.assign(form, { mode: "github", reading: false, error: "", code: "" });
      changed(); focus("[data-skill-repo]");
    } else if (action === "install" || action === "replace") void install(form, action === "replace");
    else if (action === "preview-again") preview(form);
    else {
      const entry = form.catalog?.find(({ name }) => name === button.getAttribute("data-skill-catalog"));
      if (!entry) return;
      form.entry = entry; form.scope = entry.scopes.includes("project") ? "project" : "global";
      changed(); focus('[data-skill-scope]:checked');
    }
  });

  bindSkillForm(scope, root, { current: () => form, preview, changed,
    detail: (key, open) => { if (project) { if (open) openDetails.add(key); else openDetails.delete(key); } } });
  return {
    /** @param {string} next */
    open(next) { stop(); project = next; root.scrollTop = 0; void refresh(); },
    stop,
    html: () => form ? skillInstallHtml(form) : projectSkillsHtml({ data, error, loading, openDetails, busy, result }),
  };
}

/** @param {Scope} scope @param {HTMLElement} root @param {SkillFormEvents} handlers */
function bindSkillForm(scope, root, { current, preview, changed, detail }) {
  scope.listen(root, "input", ({ target }) => {
    const form = current();
    if (!form || !(target instanceof HTMLInputElement)) return;
    if (target.hasAttribute("data-skill-repo")) form.repo = target.value;
    else if (target.hasAttribute("data-skill-ref")) form.ref = target.value;
  });
  scope.listen(root, "change", ({ target }) => {
    const form = current();
    if (!form || form.busy || form.reading || !(target instanceof HTMLInputElement)) return;
    const name = target.getAttribute("data-skill-choice"), destination = target.getAttribute("data-skill-scope");
    if (name != null) {
      if (target.checked) form.selected.add(name);
      else form.selected.delete(name);
    } else if (destination === "global" || destination === "project") form.scope = destination;
    else return;
    if (form.code === "skill_exists") { form.code = ""; form.error = ""; }
    changed();
  });
  scope.listen(root, "submit", (event) => {
    const form = current();
    if (!form || !(event.target instanceof Element) || !event.target.hasAttribute("data-skill-preview-form")) return;
    event.preventDefault(); preview(form);
  });
  scope.listen(root, "toggle", ({ target }) => {
    const key = target instanceof Element ? target.getAttribute("data-skill-detail") : null;
    if (key && target instanceof Element) detail(key, target.hasAttribute("open"));
  }, { capture: true });
}
