"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Lock, Search, UserPlus, Users } from "lucide-react";
import { studioTd, studioTh, studioTr } from "@/components/studio/chrome";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { StudioRowMenu, type StudioRowAction } from "@/components/studio/StudioRowMenu";
import { StudioToolbarSelect } from "@/components/studio/StudioSelect";
import { StudioButton } from "@/components/studio/StudioButton";
import { Banner, Card, PageHeader, StatusBadge } from "@/components/studio/ui";
import { formatDateTime, timeAgo } from "@/components/studio/users/format";
import { ConfirmDialog, FormDialog } from "@/components/ui/Dialogs";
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
import { AddMemberDialog } from "./AddMemberDialog";
import { LoginHistoryDialog } from "./LoginHistory";
import { OverridesDialog } from "./OverridesDialog";
import { SuspendDialog } from "./SuspendDialog";
import { TeamRowsBody } from "./skeletons";
import {
  EmptyPanel,
  MemberAvatar,
  MemberStatusBadge,
  QueryErrorBanner,
  RoleBadge,
  RolePicker,
  SearchField,
  TwoStepBadge,
  type SecurityViewer,
} from "./shared";

const NO_FILTERS: StaffFilters = { q: "", role: "", status: "" };

/** Quick views over the team. "no-two-step" is worked out here, the rest by the backend. */
export type TeamView = "" | "active" | "suspended" | "no-two-step";

type Pending =
  | { kind: "remove" | "reinstate" | "revoke" | "suspend" | "overrides" | "reset-mfa" | "logins" | "role"; member: AccessMember }
  | null;

/** "+2 / −1" next to the role when someone has individual permissions on top of it. */
function CustomPermissions({ member }: { member: AccessMember }) {
  if (member.granted.length === 0 && member.revoked.length === 0) return null;
  const parts = [
    member.granted.length ? `${member.granted.length} added` : null,
    member.revoked.length ? `${member.revoked.length} removed` : null,
  ].filter(Boolean);
  return (
    <span
      className="text-caption text-studio-muted"
      title={[
        member.granted.length ? `Added: ${member.granted.join(", ")}` : "",
        member.revoked.length ? `Removed: ${member.revoked.join(", ")}` : "",
      ]
        .filter(Boolean)
        .join("\n")}
    >
      + individual permissions ({parts.join(", ")})
    </span>
  );
}

export function SecurityTeam({
  viewer,
  openAddOnMount = false,
  initialView = "",
  tabs,
}: {
  viewer: SecurityViewer;
  openAddOnMount?: boolean;
  /** Preset quick view, e.g. from the Overview's "Needs attention" links. */
  initialView?: TeamView;
  /** Section tabs, rendered under the page title. */
  tabs?: ReactNode;
}) {
  const feedback = useStudioFeedback();
  const hydrated = useHydrated();

  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [view, setView] = useState<TeamView>(initialView);
  const debouncedQuery = useDebouncedValue(query.trim(), 300);
  const status: StaffStatus = view === "active" || view === "suspended" ? view : "";
  const filters: StaffFilters = { q: debouncedQuery, role: roleFilter, status };
  const filtered = Boolean(filters.q || filters.role || view);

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
  const [nextRole, setNextRole] = useState("");

  const roleList = useMemo(() => roles.data ?? [], [roles.data]);
  const roleOrder = useMemo(() => roleList.map((role) => role.key), [roleList]);
  const members = useMemo(() => {
    const sorted = sortMembers(list.data ?? [], roleOrder);
    return view === "no-two-step" ? sorted.filter((member) => member.mfa_enrolled === false) : sorted;
  }, [list.data, roleOrder, view]);
  const all = everyone.data ?? [];
  const ownerCount = activeOwnerCount(all);
  const suspendedCount = all.filter((member) => member.is_suspended).length;
  const withoutTwoStep = all.filter((member) => member.mfa_enrolled === false).length;
  const reportsTwoStep = all.some((member) => member.mfa_enrolled !== undefined);
  const pickable = assignableRoles(viewer, roleList);
  const canSeeAudit = can(viewer, "audit.view");
  const canAdd = canAddMembers(viewer);

  function clearFilters() {
    setQuery("");
    setRoleFilter("");
    setView("");
  }

  function open(kind: NonNullable<Pending>["kind"], member: AccessMember) {
    setActionError(null);
    if (kind === "role") setNextRole(member.role?.key ?? "");
    setPending({ kind, member });
  }

  async function saveRole() {
    if (pending?.kind !== "role") return;
    const member = pending.member;
    if (!nextRole || nextRole === member.role?.key) return;
    const label = roleList.find((role) => role.key === nextRole)?.name ?? nextRole;
    setActionError(null);
    try {
      await updateMember.mutateAsync({ memberId: member.id, patch: { role: nextRole } });
      feedback.toast(`${memberName(member)} is now ${label}.`);
      setPending(null);
    } catch (error) {
      // Closing the "confirm it's you" dialog is a choice, not a failure.
      if (isReauthCancelled(error)) return;
      setActionError(error instanceof Error ? error.message : "Could not change the role.");
    }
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
        feedback.toast(`${memberName(member)} has been signed out of every device.`);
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
    if (canChangeRole(viewer, member, ownerCount) && roleList.length > 0) {
      actions.push({ type: "button", label: "Change role…", onClick: () => open("role", member) });
    }
    if (canEditOverrides(viewer, member)) {
      actions.push({ type: "button", label: "Adjust individual permissions…", onClick: () => open("overrides", member) });
    }
    if (canViewLogins(viewer)) {
      actions.push({ type: "button", label: "View sign-in history", onClick: () => open("logins", member) });
    }
    if (canSeeAudit) {
      actions.push({ type: "link", label: "View their activity", href: `/studio/security/audit?actor=${member.id}` });
    }
    if (canReinstate(viewer, member)) {
      actions.push({ type: "button", label: "Reinstate account…", onClick: () => open("reinstate", member) });
    }
    if (canRevokeSessions(viewer)) {
      actions.push({ type: "button", label: "Sign out of all devices…", tone: "danger", onClick: () => open("revoke", member) });
    }
    if (canResetMfa(viewer, member)) {
      actions.push({ type: "button", label: "Reset two-step verification…", tone: "danger", onClick: () => open("reset-mfa", member) });
    }
    if (canSuspend(viewer, member, ownerCount)) {
      actions.push({ type: "button", label: "Suspend account…", tone: "danger", onClick: () => open("suspend", member) });
    }
    if (canRemoveMember(viewer, member, ownerCount)) {
      actions.push({ type: "button", label: "Remove from team…", tone: "danger", onClick: () => open("remove", member) });
    }
    return actions;
  }

  function menuCell(member: AccessMember) {
    const actions = actionsFor(member);
    if (actions.length === 0) {
      const reason = lockedReason(viewer, member, ownerCount) ?? "You can't change this member.";
      return (
        <span className="grid h-8 w-8 place-items-center text-studio-subtle" title={reason}>
          <Lock className="h-3.5 w-3.5" aria-hidden />
          <span className="sr-only">{reason}</span>
        </span>
      );
    }
    return <StudioRowMenu label={`Actions for ${memberName(member)}`} actions={actions} />;
  }

  function nameBlock(member: AccessMember, self: boolean) {
    return (
      <div className="min-w-0">
        <p className="truncate font-semibold text-studio-ink">
          {memberName(member)}
          {self ? <span className="ml-1.5 text-caption font-normal text-studio-subtle">(you)</span> : null}
        </p>
        <p className="truncate text-caption text-studio-muted">{member.email}</p>
      </div>
    );
  }

  const addButton = canAdd ? (
    <StudioButton type="button" variant="primary" size="sm" onClick={() => setAddOpen(true)} disabled={roles.isPending}>
      <UserPlus className="h-4 w-4" aria-hidden />
      Add member
    </StudioButton>
  ) : null;

  const viewOptions: Array<{ value: TeamView; label: string }> = [
    { value: "", label: "Everyone" },
    { value: "active", label: "Active" },
    { value: "suspended", label: suspendedCount ? `Suspended (${suspendedCount})` : "Suspended" },
    ...(reportsTwoStep
      ? [{ value: "no-two-step" as const, label: withoutTwoStep ? `No two-step (${withoutTwoStep})` : "No two-step" }]
      : []),
  ];

  const now = new Date();
  const pendingName = pending ? memberName(pending.member) : "";
  const confirmBusy = removeMember.isPending || reinstate.isPending || revokeSessions.isPending || resetMfa.isPending;

  // Change-role dialog facts.
  const roleTarget = pending?.kind === "role" ? pending.member : null;
  const nextRoleObj = roleList.find((role) => role.key === nextRole);
  const promoting = nextRole === OWNER_ROLE_KEY || nextRole === MANAGER_ROLE_KEY;
  const demotingOwner = roleTarget ? isOwnerMember(roleTarget) && nextRole !== OWNER_ROLE_KEY : false;
  const roleChoices: AccessRole[] = roleTarget
    ? (() => {
        // The current role stays visible (marked "Current") even when the viewer can't assign it.
        const current = roleList.find((role) => role.key === roleTarget.role?.key);
        return current && !pickable.some((role) => role.key === current.key) ? [current, ...pickable] : pickable;
      })()
    : [];

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Security"
        title="Team"
        description={
          canAdd
            ? "People who can sign in to the Studio. Only the Owner and Managers can add people or change their access."
            : "People who can sign in to the Studio. Only the Owner and Managers can add people or change their access, so you can view this list only."
        }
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

      {roles.isError ? <QueryErrorBanner title="Couldn't load roles" error={roles.error} onRetry={() => void roles.refetch()} /> : null}

      <Card padded={false} className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-studio-line p-3 sm:px-4">
          <div className="flex flex-wrap items-center gap-2">
            <SearchField
              value={query}
              onChange={setQuery}
              placeholder="Search by name or email"
              label="Search the team"
              className="min-w-[14rem] flex-1 sm:max-w-sm"
            />
            <StudioToolbarSelect
              label="Role"
              value={roleFilter}
              onChange={setRoleFilter}
              options={[{ value: "", label: "All roles" }, ...roleList.map((role) => ({ value: role.key, label: role.name }))]}
            />
            {filtered ? (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex h-9 items-center rounded-lg px-2.5 text-caption font-medium text-studio-muted hover:bg-studio-hover hover:text-studio-ink focus-visible:outline-2 focus-visible:outline-studio-accent-dark"
              >
                Clear filters
              </button>
            ) : null}
          </div>
          <div role="group" aria-label="Show" className="flex flex-wrap gap-1.5">
            {viewOptions.map((option) => {
              const active = view === option.value;
              return (
                <button
                  key={option.value || "all"}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setView(option.value)}
                  className={cn(
                    "inline-flex h-8 items-center rounded-full border px-3 text-caption font-medium transition-colors",
                    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-studio-accent-dark",
                    active
                      ? "border-studio-ink bg-studio-ink text-white"
                      : "border-studio-line bg-white text-studio-ink-soft hover:border-studio-input hover:bg-studio-hover",
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        {list.isError ? (
          <div className="p-4">
            <QueryErrorBanner title="Couldn't load the team" error={list.error} onRetry={() => void list.refetch()} />
          </div>
        ) : list.isPending ? (
          <div role="status" aria-label="Loading team">
            <TeamRowsBody />
          </div>
        ) : members.length === 0 ? (
          filtered ? (
            <EmptyPanel
              icon={<Search className="h-5 w-5" />}
              title="No one matches"
              action={
                <StudioButton variant="secondary" size="sm" onClick={clearFilters}>
                  Clear filters
                </StudioButton>
              }
            >
              {view === "no-two-step" && !query && !roleFilter
                ? "Everyone has set up two-step verification."
                : view === "suspended" && !query && !roleFilter
                  ? "No one is suspended."
                  : "Try a different name, email or role."}
            </EmptyPanel>
          ) : (
            <EmptyPanel icon={<Users className="h-5 w-5" />} title="No team members yet" action={addButton}>
              Add someone by email. If they don&apos;t have an account yet, they&apos;ll get an email to set a password.
            </EmptyPanel>
          )
        ) : (
          <div className={cn(list.isPlaceholderData && "opacity-60 transition-opacity")}>
            {/* Desktop / tablet: table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[52rem] border-collapse text-left text-small">
                <caption className="sr-only">Team members</caption>
                <thead>
                  <tr>
                    <th scope="col" className={studioTh}>Member</th>
                    <th scope="col" className={studioTh}>Role</th>
                    <th scope="col" className={studioTh}>Status</th>
                    <th scope="col" className={studioTh}>Two-step verification</th>
                    <th scope="col" className={studioTh}>Last sign-in</th>
                    <th scope="col" className={cn(studioTh, "w-14")}>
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
                          <div className="flex max-w-[20rem] items-center gap-3">
                            <MemberAvatar label={memberName(member)} self={self} owner={isOwnerMember(member)} />
                            {nameBlock(member, self)}
                          </div>
                        </td>
                        <td className={studioTd}>
                          <div className="flex flex-col items-start gap-1">
                            <RoleBadge role={member.role} isOwner={member.is_owner} />
                            <CustomPermissions member={member} />
                          </div>
                        </td>
                        <td className={studioTd}>
                          <div className="flex flex-col items-start gap-0.5">
                            <MemberStatusBadge member={member} />
                            {member.is_suspended && member.suspended_at ? (
                              <span className="text-[0.6875rem] text-studio-subtle">since {formatDateTime(member.suspended_at)}</span>
                            ) : null}
                          </div>
                        </td>
                        <td className={studioTd}>
                          {member.mfa_enrolled === undefined ? (
                            <span className="text-caption text-studio-subtle">—</span>
                          ) : (
                            <TwoStepBadge enrolled={member.mfa_enrolled} />
                          )}
                        </td>
                        <td className={cn(studioTd, "whitespace-nowrap text-studio-muted")}>
                          <span title={member.last_login ? formatDateTime(member.last_login) : "Has never signed in"}>
                            {timeAgo(member.last_login, now)}
                          </span>
                        </td>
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
                  <li key={member.id} className={cn("px-[17px] py-4", member.is_suspended && "bg-studio-danger-soft/30")}>
                    <div className="flex items-start gap-3">
                      <MemberAvatar label={memberName(member)} self={self} owner={isOwnerMember(member)} />
                      <div className="min-w-0 flex-1 text-small">
                        {nameBlock(member, self)}
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <RoleBadge role={member.role} isOwner={member.is_owner} />
                          <MemberStatusBadge member={member} />
                          <TwoStepBadge enrolled={member.mfa_enrolled} />
                        </div>
                        <p className="mt-2 text-caption text-studio-muted">
                          Last sign-in:{" "}
                          <span title={member.last_login ? formatDateTime(member.last_login) : undefined}>
                            {timeAgo(member.last_login, now)}
                          </span>
                        </p>
                        <CustomPermissions member={member} />
                      </div>
                      <div className="shrink-0">{menuCell(member)}</div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </Card>

      {!viewer.isOwner ? (
        <p className="text-caption text-studio-muted">
          Only an Owner can change an Owner or Manager, adjust individual permissions, or suspend an account. A lock
          icon means you can&apos;t change that person.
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

      {hydrated && roleTarget ? (
        <FormDialog
          open
          onClose={() => setPending(null)}
          title={`Change role for ${memberName(roleTarget)}`}
          description="The role decides what they can see and do in the Studio. The change applies straight away."
          primaryLabel={nextRoleObj && nextRole !== roleTarget.role?.key ? `Make ${nextRoleObj.name}` : "Save role"}
          busy={updateMember.isPending}
          primaryDisabled={updateMember.isPending || !nextRole || nextRole === roleTarget.role?.key}
          onPrimary={() => void saveRole()}
          error={actionError}
          size="md"
        >
          <RolePicker
            name="security-change-role"
            legend="New role"
            roles={roleChoices}
            value={nextRole}
            currentKey={roleTarget.role?.key}
            isDisabled={(role) => !pickable.some((item) => item.key === role.key)}
            onChange={(key) => {
              setNextRole(key);
              setActionError(null);
            }}
          />
          {nextRole !== roleTarget.role?.key && (promoting || demotingOwner) ? (
            <Banner tone="warning" title={demotingOwner ? "They'll lose Owner access" : `This gives ${nextRoleObj?.name ?? "them"} access`}>
              {demotingOwner
                ? `They'll keep only what the ${nextRoleObj?.name ?? "new"} role allows.`
                : nextRole === OWNER_ROLE_KEY
                  ? "Owners hold every permission and can manage roles, suspend accounts and see the full audit log."
                  : "Managers can manage content, customers and most of the team."}
            </Banner>
          ) : null}
        </FormDialog>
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

      {hydrated && pending?.kind === "logins" ? (
        <LoginHistoryDialog
          viewerId={viewer.id}
          member={{ id: pending.member.id, name: memberName(pending.member) }}
          onClose={() => setPending(null)}
        />
      ) : null}

      <ConfirmDialog
        open={pending?.kind === "remove"}
        onClose={() => setPending(null)}
        onConfirm={() => void runConfirmed()}
        title={`Remove ${pendingName} from the team?`}
        confirmLabel="Remove from team"
        tone="danger"
        busy={confirmBusy}
        error={actionError}
      >
        <p>
          They&apos;ll lose access to the Studio and be signed out straight away. Their website account stays, so you
          can add them back later.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={pending?.kind === "reinstate"}
        onClose={() => setPending(null)}
        onConfirm={() => void runConfirmed()}
        title={`Reinstate ${pendingName}?`}
        confirmLabel="Reinstate account"
        busy={confirmBusy}
        error={actionError}
      >
        <p>
          They can sign in again with their current role and permissions.
          {pending?.member.suspension_reason ? ` They were suspended for: “${pending.member.suspension_reason}”.` : ""}
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={pending?.kind === "reset-mfa"}
        onClose={() => setPending(null)}
        onConfirm={() => void runConfirmed()}
        title={`Reset two-step verification for ${pendingName}?`}
        confirmLabel="Reset two-step verification"
        tone="danger"
        busy={confirmBusy}
        error={actionError}
      >
        <p>
          Use this when someone has lost their phone. Their authenticator app and backup codes stop working, they&apos;re
          signed out everywhere, and they set up two-step verification again the next time they sign in.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={pending?.kind === "revoke"}
        onClose={() => setPending(null)}
        onConfirm={() => void runConfirmed()}
        title={`Sign ${pendingName} out of all devices?`}
        confirmLabel="Sign out of all devices"
        tone="danger"
        busy={confirmBusy}
        error={actionError}
      >
        <p>
          Every session ends now, on every device. They can sign in again straight away.
          {pending?.member.id === viewer.id ? " That includes this browser: you'll be asked to sign in again." : ""}
        </p>
      </ConfirmDialog>
    </div>
  );
}
