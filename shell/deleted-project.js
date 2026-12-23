// @ts-check

/** Leaves a deleted project's page, or its thread's, for the Workspace. @param {import("./navigation-types").DeletedProjectDeps} deps */
export function leaveDeletedProject({ world, view, convProject, go }) {
  /** The view while its project is listed: a deleted project's threads go too. @type {{ view: string; project: string } | null} */
  let here = null;
  function note() {
    const v = view(), project = convProject(v);
    if (project && world.project(project)) here = { view: v, project };
  }
  return {
    note,
    check() {
      note();
      if (here?.view === view() && !world.project(here.project)) go("ws", { remember: false });
    },
  };
}
