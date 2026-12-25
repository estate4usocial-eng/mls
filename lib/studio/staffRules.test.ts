import { describe, expect, it } from "vitest";
import type { AccessMember } from "@/lib/studio/access";
import {
  activeOwnerCount,
  assignableRoles,
  canAddMembers,
  canAssignRole,
  canChangeRole,
  canEditOverrides,
  canManageMember,
  canMoveToRole,
  canReinstate,
  canRemoveMember,
  canResetMfa,
  canRevokeSessions,
  canSuspend,
  canViewLogins,
  lockedReason,
  suspensionReasonError,
  type StaffViewer,
} from "@/lib/studio/staffRules";

function member(id: number, roleKey: string, extra: Partial<AccessMember> = {}): AccessMember {
  return {
    id,
    email: `user${id}@example.com`,
    first_name: "",
    last_name: "",
    role: { key: roleKey, name: roleKey },
    granted: [],
    revoked: [],
    is_owner: roleKey === "owner",
    is_suspended: false,
    suspended_at: null,
    suspension_reason: "",
    last_login: null,
    date_joined: "2026-01-01T00:00:00Z",
    permissions_count: 0,
    ...extra,
  };
}

const owner: StaffViewer = { id: 1, isOwner: true, isSuspended: false, permissions: [] };
const manager: StaffViewer = {
  id: 2,
  isOwner: false,
  isSuspended: false,
  permissions: ["team.view", "team.add", "team.edit", "team.delete"],
};
const viewerOnly: StaffViewer = { id: 3, isOwner: false, isSuspended: false, permissions: ["team.view"] };

const ownerRow = member(1, "owner");
const managerRow = member(2, "manager");
const supportRow = member(4, "support");
const roles = ["owner", "manager", "marketing", "support"].map((key) => ({ key }));

describe("role assignment", () => {
  it("keeps owner and manager out of a non-owner's picker", () => {
    expect(assignableRoles(manager, roles).map((r) => r.key)).toEqual(["marketing", "support"]);
    expect(assignableRoles(owner, roles).map((r) => r.key)).toEqual(["owner", "manager", "marketing", "support"]);
    expect(canAssignRole(manager, "owner")).toBe(false);
    expect(canAssignRole(manager, "analyst")).toBe(true);
  });

  it("needs team.add to add members", () => {
    expect(canAddMembers(manager)).toBe(true);
    expect(canAddMembers(viewerOnly)).toBe(false);
    expect(canAddMembers(owner)).toBe(true);
  });
});

describe("non-owner rules", () => {
  it("can't act on themselves", () => {
    expect(canManageMember(manager, managerRow)).toBe(false);
    expect(canChangeRole(manager, managerRow, 1)).toBe(false);
    expect(canRemoveMember(manager, managerRow, 1)).toBe(false);
    expect(lockedReason(manager, managerRow, 1)).toMatch(/your own/);
  });

  it("can't modify or remove owners and managers", () => {
    const otherManager = member(9, "manager");
    expect(canChangeRole(manager, otherManager, 1)).toBe(false);
    expect(canRemoveMember(manager, ownerRow, 1)).toBe(false);
    expect(lockedReason(manager, otherManager, 1)).toMatch(/Only an Owner/);
  });

  it("treats a superuser with another role as an owner", () => {
    const superuser = member(10, "support", { is_owner: true });
    expect(canManageMember(manager, superuser)).toBe(false);
  });

  it("can manage other roles with the matching permission", () => {
    expect(canChangeRole(manager, supportRow, 1)).toBe(true);
    expect(canMoveToRole(manager, supportRow, "marketing", 1)).toBe(true);
    expect(canMoveToRole(manager, supportRow, "manager", 1)).toBe(false);
    expect(canRemoveMember(manager, supportRow, 1)).toBe(true);
    expect(canChangeRole(viewerOnly, supportRow, 1)).toBe(false);
    expect(canRemoveMember(viewerOnly, supportRow, 1)).toBe(false);
  });

  it("never gets owner-only controls", () => {
    expect(canEditOverrides(manager, supportRow)).toBe(false);
    expect(canSuspend(manager, supportRow, 1)).toBe(false);
    expect(canReinstate(manager, member(5, "support", { is_suspended: true }))).toBe(false);
    expect(canRevokeSessions(manager)).toBe(false);
  });
});

describe("owner rules", () => {
  it("can do anything to other members", () => {
    expect(canChangeRole(owner, managerRow, 1)).toBe(true);
    expect(canRemoveMember(owner, managerRow, 1)).toBe(true);
    expect(canEditOverrides(owner, managerRow)).toBe(true);
    expect(canSuspend(owner, managerRow, 1)).toBe(true);
    expect(canRevokeSessions(owner)).toBe(true);
  });

  it("can't demote, remove or suspend the last active owner", () => {
    const members = [ownerRow, managerRow];
    const count = activeOwnerCount(members);
    expect(count).toBe(1);
    expect(canChangeRole(owner, ownerRow, count)).toBe(false);
    expect(canRemoveMember(owner, ownerRow, count)).toBe(false);
    expect(lockedReason(owner, ownerRow, count)).toMatch(/last Owner/);
  });

  it("can demote or remove an owner when another active owner exists", () => {
    const second = member(6, "owner");
    const count = activeOwnerCount([ownerRow, second, member(7, "owner", { is_suspended: true })]);
    expect(count).toBe(2);
    expect(canChangeRole(owner, second, count)).toBe(true);
    expect(canRemoveMember(owner, second, count)).toBe(true);
    expect(canSuspend(owner, second, count)).toBe(true);
  });

  it("can't suspend themselves, and reinstates only suspended members", () => {
    expect(canSuspend(owner, ownerRow, 2)).toBe(false);
    expect(canSuspend(owner, member(8, "support", { is_suspended: true }), 1)).toBe(false);
    expect(canReinstate(owner, member(8, "support", { is_suspended: true }))).toBe(true);
    expect(canReinstate(owner, supportRow)).toBe(false);
  });

  it("doesn't offer overrides on an owner", () => {
    expect(canEditOverrides(owner, member(6, "owner"))).toBe(false);
  });
});

describe("suspension reason", () => {
  it("is required and capped at 255 characters", () => {
    expect(suspensionReasonError("   ")).toMatch(/reason/);
    expect(suspensionReasonError("x".repeat(256))).toMatch(/255/);
    expect(suspensionReasonError("Left the company")).toBeNull();
  });
});

describe("two-step verification actions (Phase 2)", () => {
  it("lets only an Owner reset someone else's two-step verification", () => {
    expect(canResetMfa(owner, member(4, "support", { mfa_enrolled: true }))).toBe(true);
    expect(canResetMfa(manager, member(4, "support", { mfa_enrolled: true }))).toBe(false);
    expect(canResetMfa(owner, member(1, "owner", { mfa_enrolled: true }))).toBe(false);
  });

  it("hides the reset when there is nothing to reset, but not when the backend doesn't say", () => {
    expect(canResetMfa(owner, member(4, "support", { mfa_enrolled: false }))).toBe(false);
    expect(canResetMfa(owner, supportRow)).toBe(true);
  });

  it("shows sign-in history to team.view or audit.view holders", () => {
    expect(canViewLogins(viewerOnly)).toBe(true);
    expect(canViewLogins({ id: 9, isOwner: false, isSuspended: false, permissions: ["audit.view"] })).toBe(true);
    expect(canViewLogins({ id: 9, isOwner: false, isSuspended: false, permissions: ["blog.view"] })).toBe(false);
    expect(canViewLogins(owner)).toBe(true);
  });
});
