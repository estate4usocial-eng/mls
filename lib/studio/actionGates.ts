/**
 * Which Studio actions a viewer may see, screen by screen.
 *
 * A control the viewer can't use is HIDDEN, not disabled, and a screen the
 * viewer can only read renders read-only. Components read these through
 * `useModuleGates()` (StudioAccessProvider); the pure functions live here so
 * they can be tested for every role without a browser.
 *
 * UX only: the backend checks the same codes on every request.
 */
import { can, type ModuleKey, type PermissionCode, type PermissionSubject } from "@/lib/auth/permissions";

export interface ModuleGates {
  view: boolean;
  add: boolean;
  edit: boolean;
  publish: boolean;
  unpublish: boolean;
  archive: boolean;
  delete: boolean;
  export: boolean;
  permanentDelete: boolean;
  /** No write action at all: render the screen as view-only. */
  readOnly: boolean;
}

/** Every action of `module` for this viewer. Actions a module lacks are false. */
export function moduleGates(subject: PermissionSubject | null | undefined, module: ModuleKey): ModuleGates {
  const has = (action: string) => can(subject, `${module}.${action}` as PermissionCode);
  const gates = {
    view: has("view"),
    add: has("add"),
    edit: has("edit"),
    publish: has("publish"),
    unpublish: has("unpublish"),
    archive: has("archive"),
    delete: has("delete"),
    export: has("export"),
    permanentDelete: has("permanent_delete"),
  };
  const writes = gates.add || gates.edit || gates.publish || gates.unpublish || gates.archive || gates.delete || gates.permanentDelete;
  return { ...gates, readOnly: !writes };
}

/* ------------------------------------------------------------------ Blog */

export type PostRowAction = "edit" | "open" | "preview" | "view-live" | "delete";

/** Row menu of the posts list. "open" replaces "edit" for readers. */
export function postRowActions(subject: PermissionSubject | null | undefined, { live }: { live: boolean }): PostRowAction[] {
  const g = moduleGates(subject, "blog");
  const actions: PostRowAction[] = [g.edit ? "edit" : "open", "preview"];
  if (live) actions.push("view-live");
  if (g.delete) actions.push("delete");
  return actions;
}

export interface EditorControls {
  /** Inputs are read-only and no save bar shows. */
  readOnly: boolean;
  save: boolean;
  publish: boolean;
  unpublish: boolean;
  delete: boolean;
}

/** The post editor's action bar. A new post needs blog.add; an existing one blog.edit. */
export function postEditorControls(
  subject: PermissionSubject | null | undefined,
  { isNew, published }: { isNew: boolean; published: boolean },
): EditorControls {
  const g = moduleGates(subject, "blog");
  const write = isNew ? g.add : g.edit;
  return {
    readOnly: !write,
    save: write,
    publish: write && !published && g.publish,
    unpublish: write && published && g.unpublish,
    delete: !isNew && g.delete,
  };
}

/* ------------------------------------------------------------ Pre-construction */

export type PreconStatusValue = "draft" | "publish" | "private" | "archived";

/**
 * Statuses the viewer may move a project to (the current one always stays),
 * mirroring the backend's `_check_precon_status`: going live needs publish,
 * leaving "publish" needs unpublish, archiving or restoring needs archive.
 */
export function allowedPreconStatuses(
  subject: PermissionSubject | null | undefined,
  current: PreconStatusValue | null,
  all: readonly PreconStatusValue[] = ["draft", "publish", "private", "archived"],
): PreconStatusValue[] {
  const g = moduleGates(subject, "precon");
  return all.filter((next) => {
    if (next === current) return true;
    if ((next === "archived" || current === "archived") && !g.archive) return false;
    if (next === "publish") return g.publish;
    if (current === "publish" && next !== "archived") return g.unpublish;
    return true;
  });
}

/** The pre-con editor's action bar. */
export function preconEditorControls(
  subject: PermissionSubject | null | undefined,
  { isNew, status }: { isNew: boolean; status: PreconStatusValue | null },
): EditorControls {
  const g = moduleGates(subject, "precon");
  const write = isNew ? g.add : g.edit;
  return {
    readOnly: !write,
    save: write,
    publish: write && status !== "publish" && allowedPreconStatuses(subject, status).includes("publish"),
    unpublish: write && status === "publish" && g.unpublish,
    delete: !isNew && g.delete,
  };
}

/* ------------------------------------------------------------ Customers */

/**
 * Users list and profile. Archiving (and restoring) an account needs
 * customers.delete; erasing it for good needs customers.permanent_delete.
 * `delete` is kept as the archive gate for older callers.
 */
export function userDirectoryControls(subject: PermissionSubject | null | undefined) {
  const g = moduleGates(subject, "customers");
  return { export: g.export, delete: g.delete, archive: g.delete, permanentDelete: g.permanentDelete };
}

export type UserAccountAction = "archive" | "restore" | "permanent-delete";

/**
 * Account actions offered for one user, in menu order: Archive (or Restore
 * when archived) and Permanently delete, each only with its code. The server
 * still refuses yourself, team accounts for non-Owners and the last Owner.
 */
export function userAccountActions(
  subject: PermissionSubject | null | undefined,
  { archived }: { archived: boolean },
): UserAccountAction[] {
  const g = userDirectoryControls(subject);
  const actions: UserAccountAction[] = [];
  if (g.archive) actions.push(archived ? "restore" : "archive");
  if (g.permanentDelete) actions.push("permanent-delete");
  return actions;
}

/* --------------------------------------------------------- Website content */

/** Draft-and-publish editors (homepage, header, footer, contact, SEO, testimonials, keywords). */
export function siteContentControls(subject: PermissionSubject | null | undefined) {
  const g = moduleGates(subject, "site_content");
  return { readOnly: !g.edit, saveDraft: g.edit, discard: g.edit, restore: g.edit, publish: g.publish };
}

/* ------------------------------------------------- Lists with simple rows */

/**
 * Add / edit / publish-toggle / delete for list managers (news, resources,
 * research, incentives, partners, city photos, sponsored, pins, connections).
 */
export function listControls(subject: PermissionSubject | null | undefined, module: ModuleKey) {
  const g = moduleGates(subject, module);
  return {
    add: g.add,
    edit: g.edit,
    publish: g.publish,
    unpublish: g.unpublish,
    archive: g.archive,
    delete: g.delete,
    readOnly: g.readOnly,
  };
}

/* ------------------------------------------------- Submissions / assignments */

/**
 * Codes needed to move a submission from `current` to `decision`, mirroring
 * the backend's `submission_transitions.decision_permissions`: every move
 * needs edit; approving publishes; withdrawing, or moving an approved listing
 * anywhere but the archive, unpublishes; archiving or restoring needs archive.
 */
export function submissionDecisionCodes(current: string, decision: string): PermissionCode[] {
  const codes: PermissionCode[] = ["submissions.edit"];
  if (decision === "archived" || current === "archived") codes.push("submissions.archive");
  if (decision === "approved") codes.push("submissions.publish");
  else if (decision === "withdrawn" || (current === "approved" && decision !== "archived")) codes.push("submissions.unpublish");
  return codes;
}

/** Review screen controls for one submission (decisions the viewer may make, edit, feature, link, delete). */
export function submissionReviewControls(
  subject: PermissionSubject | null | undefined,
  current: string,
  decisions: readonly string[],
) {
  const g = moduleGates(subject, "submissions");
  return {
    decisions: decisions.filter(
      (decision) => decision !== current && submissionDecisionCodes(current, decision).every((code) => can(subject, code)),
    ),
    edit: g.edit,
    feature: g.edit,
    linkProject: g.edit,
    settleWithdrawal: g.edit,
    delete: g.delete,
    readOnly: !g.edit && !g.delete,
  };
}

/** Statuses a withdrawal-archived listing can go back to (backend `OWNER_ARCHIVABLE`). */
const WITHDRAWAL_RESTORABLE = new Set(["submitted", "under_review", "needs_changes", "approved"]);

/**
 * The "Withdrawal requested" card. Confirming is the `withdrawn` decision.
 * Restoring a withdrawal-archived listing is the decision back to the status
 * it had (backend `restore_target`); dismissing an older request on a listing
 * that is still up needs submissions.edit only.
 */
export function withdrawalRequestControls(
  subject: PermissionSubject | null | undefined,
  item: { status: string; archivedForWithdrawal: boolean; statusBeforeArchive: string },
) {
  const allowed = (decision: string) =>
    submissionDecisionCodes(item.status, decision).every((code) => can(subject, code));
  const restoreTo = WITHDRAWAL_RESTORABLE.has(item.statusBeforeArchive) ? item.statusBeforeArchive : "under_review";
  return {
    confirm: allowed("withdrawn"),
    restore: item.archivedForWithdrawal ? allowed(restoreTo) : can(subject, "submissions.edit"),
  };
}

/* ---------------------------------------------------------------- Security */

/** Security section tabs, in order; each shows only to viewers who may open it. */
export const SECURITY_TABS = [
  { href: "/studio/security", label: "Overview", codes: ["team.view", "audit.view"] },
  { href: "/studio/security/team", label: "Team", codes: ["team.view"] },
  { href: "/studio/security/roles", label: "Roles and permissions", codes: ["team.view"] },
  { href: "/studio/security/audit", label: "Audit log", codes: ["audit.view"] },
] as const satisfies ReadonlyArray<{ href: string; label: string; codes: readonly PermissionCode[] }>;

export function securityTabs(subject: PermissionSubject | null | undefined) {
  return SECURITY_TABS.filter((tab) => tab.codes.some((code) => can(subject, code)));
}
