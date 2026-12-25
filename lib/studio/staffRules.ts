/**
 * Who may do what on the Security → Team screen, mirroring the backend's staff
 * management rules (RBAC spec §4) so the UI never offers an action the server
 * will refuse. The server still enforces every one of these.
 *
 * Non-owners with team.add / team.edit / team.delete:
 * - can't assign the `owner` or `manager` roles
 * - can't modify or remove a member whose current role is owner or manager
 * - can't act on themselves
 *
 * Owners can do anything, except demote or remove the last owner. Role
 * matrices, per-member overrides, suspension and "sign out everywhere" are
 * Owner-only. Nobody can suspend themselves or the last active owner.
 */

import { can, type PermissionSubject } from "@/lib/auth/permissions";
import { MANAGER_ROLE_KEY, OWNER_ROLE_KEY, type AccessMember } from "@/lib/studio/access";

/** The signed-in person looking at the screen. */
export interface StaffViewer extends PermissionSubject {
  id: number;
}

type MemberFacts = Pick<AccessMember, "id" | "role" | "is_owner" | "is_suspended">;

const PROTECTED_ROLES: ReadonlySet<string> = new Set([OWNER_ROLE_KEY, MANAGER_ROLE_KEY]);

export function isProtectedRole(roleKey: string | null | undefined): boolean {
  return Boolean(roleKey && PROTECTED_ROLES.has(roleKey));
}

/** Owner role, or an owner by other means (a Django superuser). */
export function isOwnerMember(member: Pick<AccessMember, "role" | "is_owner">): boolean {
  return member.is_owner || member.role?.key === OWNER_ROLE_KEY;
}

/** Active (not suspended) owners: the ones the "last owner" rule protects. */
export function activeOwnerCount(members: ReadonlyArray<Pick<AccessMember, "role" | "is_owner" | "is_suspended">>): number {
  return members.filter((member) => isOwnerMember(member) && !member.is_suspended).length;
}

function isSelf(viewer: StaffViewer, member: Pick<AccessMember, "id">): boolean {
  return viewer.id === member.id;
}

function isLastOwner(member: MemberFacts, ownerCount: number): boolean {
  return isOwnerMember(member) && !member.is_suspended && ownerCount <= 1;
}

/** May the viewer pick `roleKey` when adding or re-assigning someone? */
export function canAssignRole(viewer: StaffViewer, roleKey: string): boolean {
  if (viewer.isOwner) return true;
  return !isProtectedRole(roleKey);
}

/** The roles the viewer may offer in a role picker, in the order given. */
export function assignableRoles<T extends { key: string }>(viewer: StaffViewer, roles: readonly T[]): T[] {
  return roles.filter((role) => canAssignRole(viewer, role.key));
}

/**
 * The non-owner "hands off" rule: not yourself, and not an owner or manager.
 * Owners pass (the last-owner rule is checked per action).
 */
export function canManageMember(viewer: StaffViewer, member: MemberFacts): boolean {
  if (viewer.isOwner) return true;
  if (isSelf(viewer, member)) return false;
  return !isOwnerMember(member) && !isProtectedRole(member.role?.key);
}

export function canAddMembers(viewer: StaffViewer): boolean {
  return can(viewer, "team.add");
}

/** Role select enabled for this member? */
export function canChangeRole(viewer: StaffViewer, member: MemberFacts, ownerCount: number): boolean {
  if (!can(viewer, "team.edit") || !canManageMember(viewer, member)) return false;
  // Changing the last owner's role would demote them.
  if (viewer.isOwner && isLastOwner(member, ownerCount)) return false;
  return true;
}

/**
 * Would moving `member` to `nextRoleKey` be allowed? Same as `canChangeRole`,
 * plus the target-role rule for non-owners.
 */
export function canMoveToRole(
  viewer: StaffViewer,
  member: MemberFacts,
  nextRoleKey: string,
  ownerCount: number,
): boolean {
  return canChangeRole(viewer, member, ownerCount) && canAssignRole(viewer, nextRoleKey);
}

export function canRemoveMember(viewer: StaffViewer, member: MemberFacts, ownerCount: number): boolean {
  if (!can(viewer, "team.delete") || !canManageMember(viewer, member)) return false;
  if (isLastOwner(member, ownerCount)) return false;
  return true;
}

/**
 * Per-member granted/revoked overrides: Owner only, and pointless on an owner
 * (who always holds everything).
 */
export function canEditOverrides(viewer: StaffViewer, member: MemberFacts): boolean {
  return viewer.isOwner && !isOwnerMember(member);
}

export function canSuspend(viewer: StaffViewer, member: MemberFacts, ownerCount: number): boolean {
  if (!viewer.isOwner || isSelf(viewer, member) || member.is_suspended) return false;
  return !isLastOwner(member, ownerCount);
}

export function canReinstate(viewer: StaffViewer, member: MemberFacts): boolean {
  return viewer.isOwner && member.is_suspended && !isSelf(viewer, member);
}

/** Owners may sign anyone out everywhere, themselves included (with a warning). */
export function canRevokeSessions(viewer: StaffViewer): boolean {
  return viewer.isOwner;
}

/** Sign-in history of another member: team.view or audit.view (Phase 2). */
export function canViewLogins(viewer: StaffViewer): boolean {
  return can(viewer, "team.view") || can(viewer, "audit.view");
}

/**
 * "Reset two-step verification": Owner only, for someone else (the backend's
 * reset is "for another user"), and only when they have something to reset.
 * An unknown enrolment (older backend) still offers it; the server decides.
 */
export function canResetMfa(viewer: StaffViewer, member: Pick<AccessMember, "id" | "mfa_enrolled">): boolean {
  return viewer.isOwner && !isSelf(viewer, member) && member.mfa_enrolled !== false;
}

export const SUSPENSION_REASON_MAX = 255;

/** Error text for a suspension reason, or null when it's acceptable. */
export function suspensionReasonError(reason: string): string | null {
  const text = reason.trim();
  if (!text) return "Give a reason. It's kept in the audit log.";
  if (text.length > SUSPENSION_REASON_MAX) return `Keep the reason under ${SUSPENSION_REASON_MAX} characters.`;
  return null;
}

/** Why a member's row has no actions, for a tooltip; null when it has some. */
export function lockedReason(viewer: StaffViewer, member: MemberFacts, ownerCount: number): string | null {
  if (isSelf(viewer, member) && !viewer.isOwner) return "You can't change your own access.";
  if (!viewer.isOwner && (isOwnerMember(member) || isProtectedRole(member.role?.key))) {
    return "Only an Owner can change an Owner or Manager.";
  }
  if (viewer.isOwner && isLastOwner(member, ownerCount)) {
    return "The last Owner can't be demoted, suspended or removed.";
  }
  return null;
}
