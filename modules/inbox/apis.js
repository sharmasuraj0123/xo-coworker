// @ts-check

// The typed readers the Inbox reads and writes through.

import { composioApi } from "../../core/platform/composio-response.js";
import { driveApi, vercelApi } from "../../core/platform/connector-response.js";
import { githubAuthApi } from "../../core/platform/github-auth-response.js";
import { inboxApi } from "../../core/platform/inbox-response.js";
import { projectSharingApi } from "../../core/platform/project-sharing-response.js";
import { scheduleApi } from "../../core/platform/schedule-response.js";

/** @import { InboxApis } from "./store-types" */

/** @type {InboxApis} */
export const inboxApis = {
  inbox: inboxApi, schedules: scheduleApi, sharing: projectSharingApi,
  connectors: {
    github: (signal) => githubAuthApi.githubStatus({ signal }),
    vercel: vercelApi.status,
    drive: (kind, signal) => driveApi(kind).remotes(signal),
    apps: composioApi.toolkits,
  },
};
