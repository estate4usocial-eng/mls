/**
 * Studio permissions (RBAC), shared by server and client code.
 *
 * Permission codes are `"<module>.<action>"`, mirroring the backend catalogue
 * (`access/catalogue.py`). The static copy here exists for typing, nav gating
 * and page guards; screens that list the catalogue (the role matrix) still
 * render from the live `GET /api/access/catalogue/` response, so a module the
 * backend adds later shows up there without a frontend release.
 *
 * Every check here is UX only. The backend enforces each permission on every
 * request; hiding a button never replaces that.
 */

export const ACTION_KEYS = [
  "view",
  "add",
  "edit",
  "publish",
  "unpublish",
  "archive",
  "delete",
  "export",
  "permanent_delete",
] as const;

export type ActionKey = (typeof ACTION_KEYS)[number];

/** These ask for step-up re-authentication (Phase 2). */
export const SENSITIVE_ACTIONS: readonly ActionKey[] = ["export", "permanent_delete"];

export const ACTION_LABELS: Record<ActionKey, string> = {
  view: "View",
  add: "Add",
  edit: "Edit",
  publish: "Publish",
  unpublish: "Unpublish",
  archive: "Archive",
  delete: "Delete",
  export: "Export",
  permanent_delete: "Permanently delete",
};

const ALL_ACTIONS = ACTION_KEYS;

/** Module key → the actions it supports, in catalogue order. */
export const MODULE_ACTIONS = {
  dashboard: ["view", "export"],
  listings: ["view", "edit", "publish", "unpublish"],
  precon: ALL_ACTIONS,
  submissions: ALL_ACTIONS,
  site_content: ["view", "edit", "publish", "unpublish"],
  blog: ALL_ACTIONS,
  news: ["view", "add", "edit", "publish", "unpublish", "archive", "delete"],
  resources: ALL_ACTIONS,
  promotions: ALL_ACTIONS,
  media: ["view", "add", "edit", "delete", "permanent_delete"],
  customers: ["view", "edit", "delete", "export", "permanent_delete"],
  enquiries: ["view", "add", "edit", "archive", "delete", "export", "permanent_delete"],
  subscribers: ["view", "export", "delete"],
  integrations: ["view", "edit"],
  team: ["view", "add", "edit", "delete"],
  audit: ["view", "export"],
  security: ["view", "edit"],
  backups: ["view", "add"],
} as const satisfies Record<string, readonly ActionKey[]>;

export type ModuleKey = keyof typeof MODULE_ACTIONS;

export const MODULE_KEYS = Object.keys(MODULE_ACTIONS) as ModuleKey[];

export const MODULE_LABELS: Record<ModuleKey, string> = {
  dashboard: "Dashboard & analytics",
  listings: "MLS listings & curation",
  precon: "Pre-construction projects & builders",
  submissions: "Listing submissions, assignments & withdrawals",
  site_content: "Website pages, sections & banners",
  blog: "Blog posts & categories",
  news: "News feed & sources",
  resources: "Resources & research",
  promotions: "Partners, incentives & sponsored",
  media: "Images & media library",
  customers: "Customer accounts",
  enquiries: "Enquiries & leads",
  subscribers: "Newsletter subscribers",
  integrations: "Integrations, APIs & technical settings",
  team: "Staff accounts",
  audit: "Audit log & activity",
  security: "Security settings",
  backups: "Backups",
};

/** Every valid `module.action` pair, typed. */
export type PermissionCode = {
  [M in ModuleKey]: `${M}.${(typeof MODULE_ACTIONS)[M][number]}`;
}[ModuleKey];

export const ALL_PERMISSIONS: readonly PermissionCode[] = MODULE_KEYS.flatMap((module) =>
  MODULE_ACTIONS[module].map((action) => `${module}.${action}` as PermissionCode),
);

const PERMISSION_SET: ReadonlySet<string> = new Set(ALL_PERMISSIONS);

export function isPermissionCode(code: string): code is PermissionCode {
  return PERMISSION_SET.has(code);
}

/** Splits `"site_content.publish"` → `["site_content", "publish"]`. */
export function splitPermission(code: string): [module: string, action: string] {
  const dot = code.indexOf(".");
  return dot < 0 ? [code, ""] : [code.slice(0, dot), code.slice(dot + 1)];
}

/** "Publish · Blog posts & categories" for a code; the raw code when unknown. */
export function permissionLabel(code: string): string {
  const [module, action] = splitPermission(code);
  const moduleLabel = MODULE_LABELS[module as ModuleKey];
  const actionLabel = ACTION_LABELS[action as ActionKey];
  return moduleLabel && actionLabel ? `${actionLabel} · ${moduleLabel}` : code;
}

/** The subset of a user that permission checks read. */
export interface PermissionSubject {
  permissions: readonly string[];
  isOwner: boolean;
  isSuspended: boolean;
}

/**
 * True when the user holds `code`.
 *
 * Owners hold everything (the backend sends them the full list too, but an
 * owner must never be locked out of a screen by a stale static copy here).
 * Suspended users hold nothing.
 */
export function can(user: PermissionSubject | null | undefined, code: PermissionCode): boolean {
  if (!user || user.isSuspended) return false;
  if (user.isOwner) return true;
  return user.permissions.includes(code);
}

/** True when the user holds at least one of `codes`. An empty list is false. */
export function canAny(
  user: PermissionSubject | null | undefined,
  codes: readonly PermissionCode[],
): boolean {
  return codes.some((code) => can(user, code));
}

/** True when the user holds every one of `codes`. */
export function canAll(
  user: PermissionSubject | null | undefined,
  codes: readonly PermissionCode[],
): boolean {
  return codes.every((code) => can(user, code));
}

/** Normalizes the `permission` field of a nav entry or guard into a list. */
export function toCodeList(value: PermissionCode | readonly PermissionCode[] | undefined): PermissionCode[] {
  if (value === undefined) return [];
  return typeof value === "string" ? [value] : [...value];
}

const LEGACY_WRITER: readonly PermissionCode[] = [
  "blog.view",
  "blog.add",
  "blog.edit",
  "blog.publish",
  "blog.unpublish",
  "blog.archive",
  "blog.delete",
];

/**
 * Permissions implied by the pre-RBAC flags, for a backend that does not send
 * `studio_permissions` yet. Old staff could open everything; old writers only
 * the blog. This keeps the Studio working unchanged while the frontend ships
 * ahead of the backend.
 */
export function legacyPermissions(flags: { isStaff: boolean; canAuthor: boolean }): PermissionCode[] {
  if (flags.isStaff) return [...ALL_PERMISSIONS];
  if (flags.canAuthor) return [...LEGACY_WRITER];
  return [];
}

/** Display name of the user's Studio role, for the sidebar and headers. */
export function studioRoleName(user: {
  studioRole: { key: string; name: string } | null;
  isOwner: boolean;
  isStaff: boolean;
}): string {
  if (user.studioRole?.name) return user.studioRole.name;
  if (user.isOwner) return "Owner";
  return user.isStaff ? "Staff" : "Writer";
}
