// @ts-check

import { isResponseObject } from "./http.js";
import { requestChecked } from "./response.js";

/** @typedef {{ status: string, id: string | null, label: string | null, owner: string | null }} SpaceIdentity */

/** connected, not_configured, rejected or unavailable. @typedef {{ status: string, user_id: string | null }} XoAccount */

/** @typedef {{ status: string, username: string | null, source: string | null }} GithubIdentity */

/** @typedef {{ checked_at: string, space: SpaceIdentity, xo: XoAccount, github: GithubIdentity }} SpaceSetup */

/** @param {unknown} v */
const nullableText = (v) => v === null || typeof v === "string";

/** @param {unknown} v @returns {v is SpaceIdentity} */
const isSpace = (v) => isResponseObject(v) && typeof v.status === "string" && [v.id, v.label, v.owner].every(nullableText);
/** @param {unknown} v @returns {v is XoAccount} */
const isXo = (v) => isResponseObject(v) && typeof v.status === "string" && nullableText(v.user_id);
/** @param {unknown} v @returns {v is GithubIdentity} */
const isGithub = (v) => isResponseObject(v) && typeof v.status === "string" && nullableText(v.username) && nullableText(v.source);
/** @param {unknown} v @returns {v is SpaceSetup} */
const isSetup = (v) => isResponseObject(v) && typeof v.checked_at === "string" && isSpace(v.space) && isXo(v.xo) && isGithub(v.github);

export const spaceSetupApi = {
  /** Who this Space is and which accounts it's verified with; never a credential. @param {AbortSignal} [signal] */
  status: (signal) => requestChecked("/space/setup/status", isSetup, { signal }),
};
