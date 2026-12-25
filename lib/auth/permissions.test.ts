import { describe, expect, it } from "vitest";
import { mapUser } from "@/lib/api/mappers";
import {
  ALL_PERMISSIONS,
  MODULE_ACTIONS,
  MODULE_KEYS,
  can,
  canAll,
  canAny,
  isPermissionCode,
  legacyPermissions,
  permissionLabel,
  splitPermission,
  studioRoleName,
  toCodeList,
} from "@/lib/auth/permissions";
import type { BackendUserProfile } from "@/lib/types/backend";

const base: BackendUserProfile = {
  id: 7,
  name: "Pat Example",
  email: "pat@example.com",
  phone: null,
  phone_verified: false,
  avatar: null,
  date_joined: "2026-01-01T00:00:00Z",
};

const subject = (permissions: string[], extra: Partial<{ isOwner: boolean; isSuspended: boolean }> = {}) => ({
  permissions,
  isOwner: false,
  isSuspended: false,
  ...extra,
});

describe("catalogue mirror", () => {
  it("lists 18 modules in catalogue order", () => {
    expect(MODULE_KEYS).toEqual([
      "dashboard",
      "listings",
      "precon",
      "submissions",
      "site_content",
      "blog",
      "news",
      "resources",
      "promotions",
      "media",
      "customers",
      "enquiries",
      "subscribers",
      "integrations",
      "team",
      "audit",
      "security",
      "backups",
    ]);
  });

  it("builds every code from module actions, with no roles module", () => {
    const expected = MODULE_KEYS.reduce((sum, key) => sum + MODULE_ACTIONS[key].length, 0);
    expect(ALL_PERMISSIONS).toHaveLength(expected);
    expect(new Set(ALL_PERMISSIONS).size).toBe(expected);
    expect(ALL_PERMISSIONS).toContain("precon.permanent_delete");
    expect(ALL_PERMISSIONS).not.toContain("listings.delete");
    expect(ALL_PERMISSIONS.some((code) => code.startsWith("roles."))).toBe(false);
  });

  it("recognises valid codes only", () => {
    expect(isPermissionCode("news.archive")).toBe(true);
    expect(isPermissionCode("news.export")).toBe(false);
    expect(isPermissionCode("roles.edit")).toBe(false);
  });

  it("splits and labels codes", () => {
    expect(splitPermission("site_content.publish")).toEqual(["site_content", "publish"]);
    expect(splitPermission("weird")).toEqual(["weird", ""]);
    expect(permissionLabel("blog.publish")).toBe("Publish · Blog posts & categories");
    expect(permissionLabel("nope.view")).toBe("nope.view");
  });
});

describe("can / canAny / canAll", () => {
  it("checks the permission list", () => {
    const user = subject(["precon.view", "precon.edit"]);
    expect(can(user, "precon.view")).toBe(true);
    expect(can(user, "precon.delete")).toBe(false);
    expect(canAny(user, ["blog.view", "precon.edit"])).toBe(true);
    expect(canAny(user, [])).toBe(false);
    expect(canAll(user, ["precon.view", "precon.edit"])).toBe(true);
    expect(canAll(user, ["precon.view", "precon.delete"])).toBe(false);
  });

  it("gives owners everything, even with an empty list", () => {
    expect(can(subject([], { isOwner: true }), "backups.add")).toBe(true);
  });

  it("gives suspended users and nobody nothing", () => {
    expect(can(subject(["precon.view"], { isSuspended: true }), "precon.view")).toBe(false);
    expect(can(subject([], { isOwner: true, isSuspended: true }), "precon.view")).toBe(false);
    expect(can(null, "precon.view")).toBe(false);
    expect(canAny(undefined, ["precon.view"])).toBe(false);
  });

  it("normalizes a guard value to a list", () => {
    expect(toCodeList(undefined)).toEqual([]);
    expect(toCodeList("blog.view")).toEqual(["blog.view"]);
    expect(toCodeList(["blog.view", "news.view"])).toEqual(["blog.view", "news.view"]);
  });
});

describe("legacy flags", () => {
  it("maps staff to everything and writers to the blog", () => {
    expect(legacyPermissions({ isStaff: true, canAuthor: false })).toHaveLength(ALL_PERMISSIONS.length);
    const writer = legacyPermissions({ isStaff: false, canAuthor: true });
    expect(writer).toContain("blog.publish");
    expect(writer.every((code) => code.startsWith("blog."))).toBe(true);
    expect(legacyPermissions({ isStaff: false, canAuthor: false })).toEqual([]);
  });

  it("names the role", () => {
    expect(studioRoleName({ studioRole: { key: "support", name: "Customer Support" }, isOwner: false, isStaff: true })).toBe(
      "Customer Support",
    );
    expect(studioRoleName({ studioRole: null, isOwner: true, isStaff: true })).toBe("Owner");
    expect(studioRoleName({ studioRole: null, isOwner: false, isStaff: true })).toBe("Staff");
    expect(studioRoleName({ studioRole: null, isOwner: false, isStaff: false })).toBe("Writer");
  });
});

describe("mapUser RBAC fields", () => {
  it("maps the new profile fields", () => {
    const user = mapUser({
      ...base,
      is_staff: true,
      can_use_studio: true,
      studio_role: { key: "support", name: "Customer Support" },
      studio_permissions: ["customers.view", "dashboard.view", "enquiries.edit", "enquiries.view"],
      is_owner: false,
      is_suspended: false,
    });
    expect(user.studioRole).toEqual({ key: "support", name: "Customer Support" });
    expect(user.permissions).toEqual(["customers.view", "dashboard.view", "enquiries.edit", "enquiries.view"]);
    expect(user.isOwner).toBe(false);
    expect(user.isSuspended).toBe(false);
    expect(user.canUseStudio).toBe(true);
  });

  it("closes the Studio when the permission list is empty, whatever can_use_studio says", () => {
    const user = mapUser({ ...base, is_staff: true, can_use_studio: true, studio_role: null, studio_permissions: [] });
    expect(user.canUseStudio).toBe(false);
    expect(user.permissions).toEqual([]);
  });

  it("closes the Studio for a suspended account", () => {
    const user = mapUser({
      ...base,
      is_staff: true,
      studio_role: { key: "owner", name: "Owner" },
      studio_permissions: ["team.view"],
      is_owner: true,
      is_suspended: true,
    });
    expect(user.canUseStudio).toBe(false);
    expect(user.permissions).toEqual([]);
    expect(user.isOwner).toBe(false);
    expect(user.isSuspended).toBe(true);
  });

  it("falls back to can_use_studio and the old flags on an older backend", () => {
    const staff = mapUser({ ...base, is_staff: true, can_author: false, can_use_studio: true });
    expect(staff.canUseStudio).toBe(true);
    expect(staff.permissions).toHaveLength(ALL_PERMISSIONS.length);
    expect(staff.studioRole).toBeNull();
    expect(staff.isOwner).toBe(false);

    const writer = mapUser({ ...base, is_staff: false, can_author: true });
    expect(writer.canUseStudio).toBe(true);
    expect(writer.permissions.every((code) => code.startsWith("blog."))).toBe(true);

    const customer = mapUser({ ...base, can_use_studio: false });
    expect(customer.canUseStudio).toBe(false);
    expect(customer.permissions).toEqual([]);
  });

  it("defaults everything to closed when the profile has no Studio fields at all", () => {
    const user = mapUser(base);
    expect(user.canUseStudio).toBe(false);
    expect(user.isStaff).toBe(false);
    expect(user.isOwner).toBe(false);
    expect(user.permissions).toEqual([]);
  });

});
