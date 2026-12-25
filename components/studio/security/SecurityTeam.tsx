"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Lock, Search, ShieldCheck, UserPlus, UserX, Users, X } from "lucide-react";
import { studioTd, studioTh, studioTr } from "@/components/studio/chrome";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { StudioRowMenu, type StudioRowAction } from "@/components/studio/StudioRowMenu";
import { StudioSelect, StudioToolbarSelect } from "@/components/studio/StudioSelect";
import { StudioButton } from "@/components/studio/StudioButton";
import { Card, PageHeader, StatCard, StatGrid, StatusBadge } from "@/components/studio/ui";
import { formatDateTime, timeAgo } from "@/components/studio/users/format";
import { ConfirmDialog } from "@/components/ui/Dialogs";
import { Skeleton } from "@/components/ui/States";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";
import { useHydrated } from "@/components/studio/security/useHydrated";
import { can } from "@/lib/auth/permissions";
import {
  useAccessRoles,
  useReinstateAccount,
  useRemoveMember,
  useResetMfa,
  useRevokeSessions,
  useStaffList,
  useUpdateMember,
} from "@/lib/queries/access";
import {
  MANAGER_ROLE_KEY,
  OWNER_ROLE_KEY,
  memberName,
  sortMembers,
  type AccessMember,
  type AccessRole,
  type StaffFilters,
  type StaffStatus,
} from "@/lib/studio/access";
import {
  activeOwnerCount,
  assignableRoles,
  canAddMembers,
  canChangeRole,
  canEditOverrides,
  canReinstate,
  canRemoveMember,
  canResetMfa,
  canRevokeSessions,
  canSuspend,
  canViewLogins,
  isOwnerMember,
  lockedReason,
} from "@/lib/studio/staffRules";
import { isReauthCancelled } from "@/lib/studio/reauth";
import { cn } from "@/lib/utils/cn";
import { formatNumber } from "@/lib/utils/format";
import { AddMemberDialog } from "./AddMemberDialog";
import { LoginHistoryDialog } from "./LoginHistory";
import { OverridesDialog } from "./OverridesDialog";
import { SuspendDialog } from "./SuspendDialog";
import { EmptyPanel, MemberAvatar, QueryErrorBanner, RoleBadge, SuspendedBadge, type SecurityViewer } from "./shared";

const NO_FILTERS: StaffFilters = { q: "", role: "", status: "" };

const STATUS_OPTIONS: Array<{ value: StaffStatus; label: string }> = [
  { value: "", label: "Any status" },
  { value: "active", label: "Active" },
  { value: "suspended", label: "Suspended" },
];

type Pending =
  | { kind: "remove" | "reinstate" | "revoke" | "suspend" | "overrides" | "reset-mfa" | "logins"; member: AccessMember }
  | null;

function TableSkeleton() {
  return (
    <div role="status" aria-label="Loading team" className="divide-y divide-studio-line-soft">
      {Array.from({ length: 5 }).map((_, index) => (
        <div key={index} className="flex items-center gap-4 px-4 py-4">
          <Skeleton className="h-9 w-9 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-56" />
          </div>
          <Skeleton className="hidden h-8 w-40 md:block" />
          <Skeleton className="hidden h-6 w-20 md:block" />
        </div>
      ))}
    </div>
  );
}

export function SecurityTeam({
  viewer,
  openAddOnMount = false,
  tabs,
}: {
  viewer: SecurityViewer;
  openAddOnMount?: boolean;
  /** Section tabs, rendered under the page title. */
  tabs?: ReactNode;
}) {
  const feedback = useStudioFeedback();
  const hydrated = useHydrated();

  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<StaffStatus>("");
  const debouncedQuery = useDebouncedValue(query.trim(), 300);
  const filters: StaffFilters = { q: debouncedQuery, role: roleFilter, status: statusFilter };
  const filtered = Boolean(filters.q || filters.role || filters.status);

  const list = useStaffList(viewer.id, filters);
  // Unfiltered list: the "last owner" rule and the counts need everyone.
  const everyone = useStaffList(viewer.id, NO_FILTERS);
  const roles = useAccessRoles(viewer.id);

  const updateMember = useUpdateMember(viewer.id);
  const removeMember = useRemoveMember(viewer.id);
  const reinstate = useReinstateAccount(viewer.id);
  const revokeSessions = useRevokeSessions(viewer.id);
  const resetMfa = useResetMfa(viewer.id);

  const [addOpen, setAddOpen] = useState(openAddOnMount);
  const [pending, setPending] = useState<Pending>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [roleBusyId, setRoleBusyId] = useState<number | null>(null);

  const roleList = useMemo(() => roles.data ?? [], [roles.data]);
  const roleOrder = useMemo(() => roleList.map((role) => role.key), [roleList]);
  const members = useMemo(() => sortMembers(list.data ?? [], roleOrder), [list.data, roleOrder]);
  const all = everyone.data ?? [];
  const ownerCount = activeOwnerCount(all);
  const suspendedCount = all.filter((member) => member.is_suspended).length;
  const ownerOrManager = all.filter((member) => isOwnerMember(member) || member.role?.key === MANAGER_ROLE_KEY).length;
  const pickable = assignableRoles(viewer, roleList);
  const canSeeAudit = can(viewer, "audit.view");

  function rolesFor(member: AccessMember): AccessRole[] {
    // The current role stays in the list (shown, not selectable) even when the
    // viewer may not assign it, so the select never shows a blank value.
    const current = roleList.find((role) => role.key === member.role?.key);
    return current && !pickable.some((role) => role.key === current.key) ? [current, ...pickable] : pickable;
  }

  async function changeRole(member: AccessMember, nextKey: string) {
    if (!nextKey || nextKey === member.role?.key) return;
    const next = roleList.find((role) => role.key === nextKey);
    const label = next?.name ?? nextKey;
    const promoting = nextKey === OWNER_ROLE_KEY || nextKey === MANAGER_ROLE_KEY;
    const demotingOwner = isOwnerMember(member);
    if (promoting || demotingOwner) {
      const accepted = await feedback.confirm({
        title: `Make ${memberName(member)} ${label}?`,
        message: promoting
          ? nextKey === OWNER_ROLE_KEY
            ? "Owners hold every permission, manage roles, overrides and suspensions, and can see the full audit log."
            : "Managers can manage content, customers and most of the team."
          : `They will lose Owner access and keep only what the ${label} role allows.`,
        confirmLabel: `Make ${label}`,
        destructive: demotingOwner,
      });
      if (!accepted) return;
    }
    setRoleBusyId(member.id);
    try {
      await updateMember.mutateAsync({ memberId: member.id, patch: { role: nextKey } });
      feedback.toast(`${memberName(member)} is now ${label}.`);
    } catch (error) {
      // Closing the "confirm it's you" dialog is a choice, not a failure.
      if (isReauthCancelled(error)) return;
      feedback.toast(error instanceof Error ? error.message : "Could not change the role.", { error: true });
    } finally {
      setRoleBusyId(null);
    }
  }

  function open(kind: NonNullable<Pending>["kind"], member: AccessMember) {
    setActionError(null);
    setPending({ kind, member });
  }

  async function runConfirmed() {
    if (!pending) return;
    const { kind, member } = pending;
    setActionError(null);
    try {
      if (kind === "remove") {
        await removeMember.mutateAsync(member.id);
        feedback.toast(`${memberName(member)} no longer has Studio access.`);
      } else if (kind === "reinstate") {
        await reinstate.mutateAsync(member.id);
        feedback.toast(`${memberName(member)} can sign in again.`);
      } else if (kind === "revoke") {
        await revokeSessions.mutateAsync(member.id);
        feedback.toast(`${memberName(member)} has been signed out everywhere.`);
      } else if (kind === "reset-mfa") {
        await resetMfa.mutateAsync(member.id);
        feedback.toast(`Two-step verification reset for ${memberName(member)}. They'll set it up again at their next sign-in.`);
      }
      setPending(null);
    } catch (error) {
      if (isReauthCancelled(error)) return;
      setActionError(error instanceof Error ? error.message : "That didn't work. Please try again.");
    }
  }

  function actionsFor(member: AccessMember): StudioRowAction[] {
    const actions: StudioRowAction[] = [];
    if (canEditOverrides(viewer, member)) {
      actions.push({ type: "button", label: "Edit individual permissions", onClick: () => open("overrides", member) });
    }
    if (canSeeAudit) {
      actions.push({ type: "link", label: "View their activity", href: `/studio/security/audit?actor=${member.id}` });
    }
    if (canViewLogins(viewer)) {
      actions.push({ type: "button", label: "View sign-in history", onClick: () => open("logins", member) });
    }
    if (canRevokeSessions(viewer)) {
      actions.push({ type: "button", label: "Sign out everywhere", onClick: () => open("revoke", member) });
    }
    if (canResetMfa(viewer, member)) {
      actions.push({ type: "button", label: "Reset two-step verification…", tone: "danger", onClick: () => open("reset-mfa", member) });
    }
    if (canReinstate(viewer, member)) {
      actions.push({ type: "button", label: "Reinstate account", onClick: () => open("reinstate", member) });
    }
    if (canSuspend(viewer, member, ownerCount)) {
      actions.push({ type: "button", label: "Suspend account…", tone: "danger", onClick: () => open("suspend", member) });
    }
    if (canRemoveMember(viewer, member, ownerCount)) {
      actions.push({ type: "button", label: "Remove from team", tone: "danger", onClick: () => open("remove", member) });
    }
    return actions;
  }

  function roleCell(member: AccessMember, className?: string) {
    if (!canChangeRole(viewer, member, ownerCount) || roleList.length === 0) {
      const reason = lockedReason(viewer, member, ownerCount);
      return (
        <span className="inline-flex items-center gap-1.5" title={reason ?? undefined}>
          <RoleBadge role={member.role} isOwner={member.is_owner} />
          {reason ? <Lock className="h-3.5 w-3.5 text-studio-subtle" aria-label={reason} /> : null}
        </span>
      );
    }
    const options = rolesFor(member);
    return (
      <StudioSelect
        aria-label={`Role for ${memberName(member)}`}
        value={member.role?.key ?? ""}
        disabled={roleBusyId === member.id}
        onChange={(event) => void changeRole(member, event.target.value)}
        className={className}
      >
        {member.role ? null : <option value="">No role</option>}
        {options.map((role) => (
          <option key={role.key} value={role.key} disabled={!pickable.some((item) => item.key === role.key)}>
            {role.name}
          </option>
        ))}
      </StudioSelect>
    );
  }

  function permissionsCell(member: AccessMember) {
    return (
      <span className="inline-flex flex-wrap items-center gap-1.5">
        <span className="font-semibold tabular-nums text-studio-ink">{formatNumber(member.permissions_count)}</span>
        {member.granted.length ? (
          <span className="text-caption font-semibold text-studio-success" title={member.granted.join(", ")}>
            +{member.granted.length}
          </span>
        ) : null}
        {member.revoked.length ? (
          <span className="text-caption font-semibold text-studio-danger" title={member.revoked.join(", ")}>
            −{member.revoked.length}
          </span>
        ) : null}
      </span>
    );
  }

  function statusCell(member: AccessMember) {
    return member.is_suspended ? (
      <span className="inline-flex flex-col items-start gap-0.5">
        <SuspendedBadge reason={member.suspension_reason} />
        {member.suspended_at ? <span className="text-[0.6875rem] text-studio-subtle">{formatDateTime(member.suspended_at)}</span> : null}
      </span>
    ) : (
      <StatusBadge tone="success">Active</StatusBadge>
    );
  }

  /** Phase 2: has the member set up an authenticator? Unknown on an older backend. */
  function mfaCell(member: AccessMember) {
    if (member.mfa_enrolled === undefined) {
      return <span className="text-caption text-studio-subtle">—</span>;
    }
    return member.mfa_enrolled ? (
      <StatusBadge tone="success">On</StatusBadge>
    ) : (
      <span title="They'll be asked to set it up at their next sign-in.">
        <StatusBadge tone="warning">Not set up</StatusBadge>
      </span>
    );
  }

  function menuCell(member: AccessMember) {
    const actions = actionsFor(member);
    if (actions.length === 0) {
      const reason = lockedReason(viewer, member, ownerCount);
      return (
        <span className="text-caption text-studio-subtle" title={reason ?? undefined}>
          —
        </span>
      );
    }
    return <StudioRowMenu label={`Actions for ${member.email}`} actions={actions} />;
  }

  const addButton = canAddMembers(viewer) ? (
    <StudioButton type="button" variant="primary" size="sm" onClick={() => setAddOpen(true)} disabled={roles.isPending}>
      <UserPlus className="h-4 w-4" aria-hidden />
      Add team member
    </StudioButton>
  ) : null;

  const now = new Date();
  const pendingName = pending ? memberName(pending.member) : "";
  const confirmBusy = removeMember.isPending || reinstate.isPending || revokeSessions.isPending || resetMfa.isPending;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Security"
        title="Team"
        description="Everyone with Studio access, their role, and what they can do."
        meta={
          everyone.data ? (
            <StatusBadge dot={false}>
              {all.length} {all.length === 1 ? "member" : "members"}
            </StatusBadge>
          ) : undefined
        }
        actions={addButton}
      />
      {tabs}

      {everyone.data ? (
        <StatGrid className="xl:grid-cols-3">
          <StatCard label="Team members" value={formatNumber(all.length)} icon={Users} hint="People with Studio access" />
          <StatCard
            label="Owners and managers"
            value={formatNumber(ownerOrManager)}
            icon={ShieldCheck}
            tone="accent"
            hint={`${formatNumber(ownerCount)} active ${ownerCount === 1 ? "owner" : "owners"}`}
          />
          <StatCard
            label="Suspended"
            value={formatNumber(suspendedCount)}
            icon={UserX}
            tone={suspendedCount ? "warning" : "default"}
            hint="Can't sign in"
            className="min-[480px]:col-span-2 xl:col-span-1"
          />
        </StatGrid>
      ) : null}

      {roles.isError ? <QueryErrorBanner title="Couldn't load roles" error={roles.error} onRetry={() => void roles.refetch()} /> : null}

      <Card padded={false} className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-studio-line p-3 sm:px-4">
          <div className="relative min-w-[14rem] flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-studio-subtle" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Name or email"
              aria-label="Search the team"
              className="h-9 w-full rounded-lg border border-studio-input bg-white pl-9 pr-9 text-small text-studio-ink placeholder:text-studio-subtle focus:border-studio-accent-dark focus:outline-none"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-md text-studio-subtle hover:bg-studio-hover hover:text-studio-ink"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            ) : null}
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <StudioToolbarSelect
              label="Role"
              value={roleFilter}
              onChange={setRoleFilter}
              options={[{ value: "", label: "Any role" }, ...roleList.map((role) => ({ value: role.key, label: role.name }))]}
            />
            <StudioToolbarSelect
              label="Status"
              value={statusFilter}
              onChange={(value) => setStatusFilter(value as StaffStatus)}
              options={STATUS_OPTIONS}
            />
          </div>
        </div>

        {list.isError ? (
          <div className="p-4">
            <QueryErrorBanner title="Couldn't load the team" error={list.error} onRetry={() => void list.refetch()} />
          </div>
        ) : list.isPending ? (
          <TableSkeleton />
        ) : members.length === 0 ? (
          filtered ? (
            <EmptyPanel icon={<Search className="h-5 w-5" />} title="No one matches">
              Try another name, role or status.
            </EmptyPanel>
          ) : (
            <EmptyPanel icon={<Users className="h-5 w-5" />} title="No team members yet" action={addButton}>
              Add someone by email. New people get an email to set their password.
            </EmptyPanel>
          )
        ) : (
          <div className={cn(list.isPlaceholderData && "opacity-60 transition-opacity")}>
            {/* Desktop / tablet: table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[62rem] border-collapse text-left text-small">
                <thead>
                  <tr>
                    <th scope="col" className={studioTh}>Member</th>
                    <th scope="col" className={studioTh}>Role</th>
                    <th scope="col" className={studioTh}>Status</th>
                    <th scope="col" className={studioTh}>Two-step</th>
                    <th scope="col" className={studioTh}>Last sign-in</th>
                    <th scope="col" className={studioTh}>Permissions</th>
                    <th scope="col" className={cn(studioTh, "w-12")}>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {members.map((member) => {
                    const self = member.id === viewer.id;
                    return (
                      <tr key={member.id} className={cn(studioTr, "last:[&>td]:border-b-0", member.is_suspended && "bg-studio-danger-soft/30")}>
                        <td className={studioTd}>
                          <div className="flex items-center gap-3">
                            <MemberAvatar label={memberName(member)} self={self} owner={isOwnerMember(member)} />
                            <div className="min-w-0">
                              <p className="max-w-[16rem] truncate font-semibold text-studio-ink">
                                {memberName(member)}
                                {self ? <span className="ml-1.5 text-caption font-normal text-studio-subtle">(you)</span> : null}
                              </p>
                              <p className="max-w-[16rem] truncate text-caption text-studio-muted">{member.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className={studioTd}>{roleCell(member, "w-full max-w-[14rem]")}</td>
                        <td className={studioTd}>{statusCell(member)}</td>
                        <td className={studioTd}>{mfaCell(member)}</td>
                        <td className={cn(studioTd, "whitespace-nowrap text-studio-muted")} title={formatDateTime(member.last_login)}>
                          {timeAgo(member.last_login, now)}
                        </td>
                        <td className={studioTd}>{permissionsCell(member)}</td>
                        <td className={cn(studioTd, "text-right")}>{menuCell(member)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Phone: cards */}
            <ul className="divide-y divide-studio-line-soft md:hidden">
              {members.map((member) => {
                const self = member.id === viewer.id;
                return (
                  <li key={member.id} className="space-y-3 px-[17px] py-4">
                    <div className="flex items-start gap-3">
                      <MemberAvatar label={memberName(member)} self={self} owner={isOwnerMember(member)} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-small font-semibold text-studio-ink">
                          {memberName(member)}
                          {self ? <span className="ml-1.5 text-caption font-normal text-studio-subtle">(you)</span> : null}
                        </p>
                        <p className="truncate text-caption text-studio-muted">{member.email}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-caption text-studio-muted">
                          {statusCell(member)}
                          {member.mfa_enrolled === undefined ? null : (
                            <span className="inline-flex items-center gap-1">Two-step {mfaCell(member)}</span>
                          )}
                          <span>Signed in {timeAgo(member.last_login, now).toLowerCase()}</span>
                          <span className="inline-flex items-center gap-1">{permissionsCell(member)} permissions</span>
                        </div>
                      </div>
                      <div className="shrink-0">{menuCell(member)}</div>
                    </div>
                    {roleCell(member, "w-full")}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </Card>

      {!viewer.isOwner ? (
        <p className="text-caption text-studio-muted">
          Only an Owner can change an Owner or Manager, grant or revoke single permissions, or suspend an account.
        </p>
      ) : null}

      {hydrated ? (
        <AddMemberDialog
          open={addOpen}
          onClose={() => {
            setAddOpen(false);
            // Drop ?add=1 so a reload doesn't reopen the dialog.
            if (new URLSearchParams(window.location.search).has("add")) {
              window.history.replaceState(null, "", window.location.pathname);
            }
          }}
          viewer={viewer}
          roles={pickable}
          onAdded={(member, invited) =>
            feedback.toast(invited ? `Invite sent to ${member.email}.` : `${member.email} added to the team.`)
          }
        />
      ) : null}

      {hydrated && pending?.kind === "overrides" ? (
        <OverridesDialog
          viewer={viewer}
          member={pending.member}
          roles={roleList}
          onClose={() => setPending(null)}
          onSaved={() => {
            feedback.toast(`Permissions updated for ${memberName(pending.member)}.`);
            setPending(null);
          }}
        />
      ) : null}

      {hydrated && pending?.kind === "suspend" ? (
        <SuspendDialog
          viewer={viewer}
          member={pending.member}
          onClose={() => setPending(null)}
          onSuspended={() => {
            feedback.toast(`${memberName(pending.member)} is suspended and signed out.`);
            setPending(null);
          }}
        />
      ) : null}

      <ConfirmDialog
        open={pending?.kind === "remove"}
        onClose={() => setPending(null)}
        onConfirm={() => void runConfirmed()}
        title="Remove from the team?"
        confirmLabel="Remove access"
        tone="danger"
        busy={confirmBusy}
        error={actionError}
      >
        <p>
          <strong className="text-studio-ink">{pendingName}</strong> keeps their site account but loses Studio access
          and is signed out of the Studio at once.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={pending?.kind === "reinstate"}
        onClose={() => setPending(null)}
        onConfirm={() => void runConfirmed()}
        title="Reinstate this account?"
        confirmLabel="Reinstate"
        busy={confirmBusy}
        error={actionError}
      >
        <p>
          <strong className="text-studio-ink">{pendingName}</strong> can sign in again with their current role and
          permissions.
          {pending?.member.suspension_reason ? ` They were suspended for: “${pending.member.suspension_reason}”.` : ""}
        </p>
      </ConfirmDialog>

      {hydrated && pending?.kind === "logins" ? (
        <LoginHistoryDialog
          viewerId={viewer.id}
          member={{ id: pending.member.id, name: memberName(pending.member) }}
          onClose={() => setPending(null)}
        />
      ) : null}

      <ConfirmDialog
        open={pending?.kind === "reset-mfa"}
        onClose={() => setPending(null)}
        onConfirm={() => void runConfirmed()}
        title="Reset two-step verification?"
        confirmLabel="Reset two-step verification"
        tone="danger"
        busy={confirmBusy}
        error={actionError}
      >
        <p>
          <strong className="text-studio-ink">{pendingName}</strong>&apos;s authenticator app and backup codes stop
          working, and they&apos;re signed out everywhere. They set up two-step verification again the next time they
          sign in. Use this when someone has lost their phone.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={pending?.kind === "revoke"}
        onClose={() => setPending(null)}
        onConfirm={() => void runConfirmed()}
        title="Sign out everywhere?"
        confirmLabel="Sign out everywhere"
        tone="danger"
        busy={confirmBusy}
        error={actionError}
      >
        <p>
          Every session for <strong className="text-studio-ink">{pendingName}</strong> ends now, on every device. They
          can sign in again straight away.
          {pending?.member.id === viewer.id ? " That includes this browser: you'll be asked to sign in again." : ""}
        </p>
      </ConfirmDialog>
    </div>
  );
}
