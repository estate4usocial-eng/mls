/**
 * The seven built-in Studio roles, as the backend seeds them
 * (`access/catalogue.py` DEFAULT_ROLES). Tests use these to check what each
 * role sees; the live app always reads the signed-in user's own permission
 * list from the backend, never this copy.
 */
import {
  ALL_PERMISSIONS,
  MODULE_ACTIONS,
  type ActionKey,
  type ModuleKey,
  type PermissionCode,
  type PermissionSubject,
} from "@/lib/auth/permissions";

export type DefaultRoleKey = "owner" | "manager" | "marketing" | "listing_data" | "support" | "analyst" | "developer";

const EDITORIAL: readonly ActionKey[] = ["view", "add", "edit", "publish", "unpublish", "archive"];
const CONTENT_MODULES: readonly ModuleKey[] = ["precon", "submissions", "site_content", "blog", "news", "resources", "promotions", "media"];
const MARKETING_MODULES: readonly ModuleKey[] = ["site_content", "blog", "news", "resources", "promotions", "media"];

/** Every `module.action` pair the module supports (like `_grant` in catalogue.py). */
function grant(modules: readonly ModuleKey[], actions: readonly ActionKey[]): PermissionCode[] {
  return modules.flatMap((module) =>
    actions
      .filter((action) => (MODULE_ACTIONS[module] as readonly string[]).includes(action))
      .map((action) => `${module}.${action}` as PermissionCode),
  );
}

const sorted = (codes: PermissionCode[]) => [...new Set(codes)].sort();

export const DEFAULT_ROLE_PERMISSIONS: Record<DefaultRoleKey, readonly PermissionCode[]> = {
  owner: [...ALL_PERMISSIONS],
  manager: sorted([
    ...grant(CONTENT_MODULES, [...EDITORIAL, "delete"]),
    ...grant(["listings"], ["view", "edit", "publish", "unpublish"]),
    ...grant(["customers"], ["view", "edit"]),
    ...grant(["enquiries"], ["view", "add", "edit", "archive", "delete"]),
    ...grant(["subscribers"], ["view"]),
    ...grant(["team"], ["view", "add", "edit", "delete"]),
    ...grant(["dashboard", "integrations"], ["view"]),
  ]),
  marketing: sorted([...grant(MARKETING_MODULES, EDITORIAL), ...grant(["dashboard"], ["view"])]),
  listing_data: sorted([
    ...grant(["listings"], ["view", "edit", "publish", "unpublish"]),
    ...grant(["precon"], EDITORIAL),
    ...grant(["submissions"], ["view", "edit", "publish", "unpublish", "archive"]),
    ...grant(["media"], ["view", "add"]),
    ...grant(["dashboard"], ["view"]),
  ]),
  support: sorted([...grant(["enquiries"], ["view", "edit"]), ...grant(["customers", "dashboard"], ["view"])]),
  analyst: sorted(
    grant(["dashboard", "listings", "precon", "submissions", "blog", "news", "resources", "promotions"], ["view"]),
  ),
  developer: sorted([...grant(["integrations"], ["view", "edit"]), ...grant(["dashboard", "audit"], ["view"])]),
};

export const DEFAULT_ROLE_KEYS = Object.keys(DEFAULT_ROLE_PERMISSIONS) as DefaultRoleKey[];

/** A permission subject holding a default role, as the Studio layout builds it. */
export function roleSubject(role: DefaultRoleKey, overrides: Partial<PermissionSubject> = {}): PermissionSubject {
  return {
    permissions: DEFAULT_ROLE_PERMISSIONS[role],
    isOwner: role === "owner",
    isSuspended: false,
    ...overrides,
  };
}
