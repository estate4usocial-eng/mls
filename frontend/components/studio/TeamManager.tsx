"use client";

import { useState, useSyncExternalStore } from "react";
import { PenLine, ShieldCheck, UserPlus, Users } from "lucide-react";
import { StudioAlert, StudioBanner, studioTd, studioTh, studioTr } from "@/components/studio/chrome";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { StudioRowMenu } from "@/components/studio/StudioRowMenu";
import { StudioSelect } from "@/components/studio/StudioSelect";
import { ConfirmDialog, FormDialog } from "@/components/ui/Dialogs";
import { Field, Input } from "@/components/ui/Field";
import { StudioButton } from "@/components/studio/StudioButton";
import { Card, CardHeader, InsetBlock, PageHeader, StatCard, StatGrid, StatusBadge } from "@/components/studio/ui";
import { teamRoleOf, type TeamMember, type TeamRole } from "@/lib/api/studio";
import {
  useGrantStudioAccess,
  useRevokeStudioAccess,
  useUpdateStudioRole,
} from "@/lib/queries/studio";
import { cn } from "@/lib/utils/cn";
import { formatRelativeTime } from "@/lib/utils/format";

const ROLE_LABEL: Record<TeamRole, string> = {
  author: "Writer",
  admin: "Administrator",
};

const ROLE_OPTIONS = (
  <>
    <option value="author">Writer — blog only</option>
    <option value="admin">Administrator — full Studio</option>
  </>
);

const noopSubscribe = () => () => {};

/** False during SSR and hydration, true afterwards — keeps portals out of the server HTML. */
function useHydrated() {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

function initialsOf(member: TeamMember) {
  const source = (member.name || member.email).trim();
  if (!source) return "?";
  const words = source.split(/[\s@._-]+/).filter(Boolean);
  const letters = words.length > 1 ? words[0][0] + words[1][0] : source.slice(0, 2);
  return letters.toUpperCase();
}

function MemberAvatar({ member, self }: { member: TeamMember; self: boolean }) {
  return (
    <span
      className={cn(
        "grid h-9 w-9 shrink-0 place-items-center rounded-full text-caption font-semibold tracking-wide",
        self ? "bg-studio-ink text-white" : member.isStaff ? "bg-studio-accent-soft text-studio-accent-dark" : "bg-studio-chip text-studio-ink-soft",
      )}
      title={member.name || member.email}
      aria-hidden="true"
    >
      {initialsOf(member)}
    </span>
  );
}

function RoleBadge({ role }: { role: TeamRole }) {
  return <StatusBadge tone={role === "admin" ? "accent" : "neutral"}>{ROLE_LABEL[role]}</StatusBadge>;
}

export function TeamManager({
  members: initialMembers,
  currentUserId,
  justAdded = false,
  openInviteOnMount = false,
}: {
  members: TeamMember[];
  currentUserId: number;
  justAdded?: boolean;
  openInviteOnMount?: boolean;
}) {
  const feedback = useStudioFeedback();
  const updateRole = useUpdateStudioRole();
  const revokeAccess = useRevokeStudioAccess();
  const grantAccess = useGrantStudioAccess();
  const busy = updateRole.isPending || revokeAccess.isPending || grantAccess.isPending;
  const hydrated = useHydrated();

  const [members, setMembers] = useState(initialMembers);
  const [error, setError] = useState<string | null>(null);
  const [pendingRevoke, setPendingRevoke] = useState<TeamMember | null>(null);
  const [revokeError, setRevokeError] = useState<string | null>(null);
  // `?invite=1` opens the dialog on arrival; the dialog only renders once hydrated.
  const [inviteOpen, setInviteOpen] = useState(openInviteOnMount);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<TeamRole>("author");
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteDirty, setInviteDirty] = useState(false);
  const [discardInvite, setDiscardInvite] = useState(false);

  const adminCount = members.filter((member) => member.isStaff).length;
  const writerCount = members.length - adminCount;

  function upsertMember(member: TeamMember) {
    setMembers((current) => {
      const without = current.filter((row) => row.id !== member.id);
      return [...without, member].sort((a, b) => Number(b.isStaff) - Number(a.isStaff) || a.email.localeCompare(b.email));
    });
  }

  function openInvite() {
    setInviteOpen(true);
    setInviteEmail("");
    setInviteRole("author");
    setInviteError(null);
    setInviteDirty(false);
  }

  function requestCloseInvite() {
    if (inviteDirty && inviteEmail.trim()) {
      setDiscardInvite(true);
      return;
    }
    setInviteOpen(false);
    setInviteError(null);
  }

  async function changeRole(member: TeamMember, next: TeamRole) {
    if (teamRoleOf(member) === next) return;
    if (next === "admin") {
      const accepted = await feedback.confirm({
        title: "Make this person an administrator?",
        message: `${member.email} will get full Studio access, including listings, site settings, and team management.`,
        confirmLabel: "Make administrator",
      });
      if (!accepted) return;
    }
    setError(null);
    try {
      const updated = await updateRole.mutateAsync({ memberId: member.id, role: next });
      upsertMember(updated);
      feedback.toast(`${member.email} is now a ${ROLE_LABEL[next].toLowerCase()}.`);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Could not update access.";
      setError(message);
      feedback.toast(message, { error: true });
    }
  }

  async function revoke() {
    const member = pendingRevoke;
    if (!member) return;
    setRevokeError(null);
    try {
      await revokeAccess.mutateAsync(member.id);
      setMembers((current) => current.filter((row) => row.id !== member.id));
      setPendingRevoke(null);
      feedback.toast(`${member.email} no longer has Studio access.`);
    } catch (caught) {
      setRevokeError(caught instanceof Error ? caught.message : "Could not revoke access.");
    }
  }

  async function invite() {
    const trimmed = inviteEmail.trim();
    if (!trimmed) {
      setInviteError("Enter an email address.");
      return;
    }
    setInviteError(null);
    try {
      const member = await grantAccess.mutateAsync({ email: trimmed, role: inviteRole });
      upsertMember(member);
      setInviteOpen(false);
      setInviteDirty(false);
      feedback.toast(`${trimmed} added to the team.`);
    } catch (caught) {
      setInviteError(caught instanceof Error ? caught.message : "Could not grant access.");
    }
  }

  function requestRevoke(member: TeamMember) {
    setRevokeError(null);
    setPendingRevoke(member);
  }

  function roleControl(member: TeamMember, self: boolean, className?: string) {
    const currentRole = teamRoleOf(member);
    if (self) return <RoleBadge role={currentRole} />;
    return (
      <StudioSelect
        aria-label={`Access level for ${member.email}`}
        value={currentRole}
        disabled={busy}
        onChange={(event) => void changeRole(member, event.target.value as TeamRole)}
        className={className}
      >
        {ROLE_OPTIONS}
      </StudioSelect>
    );
  }

  function rowMenu(member: TeamMember) {
    return (
      <StudioRowMenu
        label={`Actions for ${member.email}`}
        actions={[
          { type: "button", label: "Remove access", tone: "danger", onClick: () => requestRevoke(member) },
        ]}
      />
    );
  }

  const addButton = (
    <StudioButton type="button" variant="primary" size="sm" onClick={openInvite}>
      <UserPlus className="h-4 w-4" aria-hidden />
      Add team member
    </StudioButton>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Workspace"
        title="Team"
        description="Writers manage blog posts. Administrators manage the full console."
        meta={<StatusBadge dot={false}>{members.length} {members.length === 1 ? "member" : "members"}</StatusBadge>}
        actions={addButton}
      />

      {justAdded ? (
        <StudioBanner tone="success" title="Team member added">
          You can change their access below.
        </StudioBanner>
      ) : null}
      {error ? <StudioAlert>{error}</StudioAlert> : null}

      <StatGrid className="xl:grid-cols-3">
        <StatCard label="Team members" value={members.length} icon={Users} hint="People with Studio access" />
        <StatCard label="Administrators" value={adminCount} icon={ShieldCheck} tone="accent" hint="Full console and team management" />
        <StatCard label="Writers" value={writerCount} icon={PenLine} hint="Blog posts only" className="min-[480px]:col-span-2 xl:col-span-1" />
      </StatGrid>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <Card padded={false} className="overflow-hidden">
          <div className="border-b border-studio-line px-[17px] py-4 sm:px-6">
            <CardHeader
              title="Members"
              description="Change someone's access level inline. You can't change or remove your own access."
            />
          </div>

          {members.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-14 text-center">
              <span className="mb-3 grid h-11 w-11 place-items-center rounded-full bg-studio-chip text-studio-muted" aria-hidden>
                <Users className="h-5 w-5" />
              </span>
              <p className="text-[1rem] font-semibold text-studio-ink">No team members yet</p>
              <p className="mt-1 max-w-sm text-small text-studio-muted">
                Invite a writer or administrator. They need a site account first.
              </p>
              <div className="mt-4">{addButton}</div>
            </div>
          ) : (
            <>
              {/* Desktop / tablet: table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[40rem] border-collapse text-left text-small">
                  <thead>
                    <tr>
                      <th scope="col" className={studioTh}>
                        Member
                      </th>
                      <th scope="col" className={studioTh}>
                        Role
                      </th>
                      <th scope="col" className={studioTh}>
                        Access level
                      </th>
                      <th scope="col" className={studioTh}>
                        Joined
                      </th>
                      <th scope="col" className={cn(studioTh, "w-12")}>
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {members.map((member) => {
                      const self = member.id === currentUserId;
                      return (
                        <tr key={member.id} className={cn(studioTr, "last:[&>td]:border-b-0")}>
                          <td className={studioTd}>
                            <div className="flex items-center gap-3">
                              <MemberAvatar member={member} self={self} />
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-studio-ink">
                                  {member.name || member.email}
                                  {self ? <span className="ml-1.5 text-caption font-normal text-studio-subtle">(you)</span> : null}
                                </p>
                                <p className="truncate text-caption text-studio-muted">{member.email}</p>
                              </div>
                            </div>
                          </td>
                          <td className={studioTd}>
                            <RoleBadge role={teamRoleOf(member)} />
                          </td>
                          <td className={studioTd}>
                            {self ? (
                              <span className="text-caption text-studio-subtle">Your own access</span>
                            ) : (
                              roleControl(member, false, "w-full max-w-[15rem]")
                            )}
                          </td>
                          <td className={cn(studioTd, "whitespace-nowrap text-studio-muted")}>
                            {formatRelativeTime(member.dateJoined)}
                          </td>
                          <td className={cn(studioTd, "text-right")}>
                            {self ? <span className="text-caption text-studio-subtle">—</span> : rowMenu(member)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Phone: cards */}
              <ul className="divide-y divide-studio-line-soft md:hidden">
                {members.map((member) => {
                  const self = member.id === currentUserId;
                  return (
                    <li key={member.id} className="space-y-3 px-[17px] py-4">
                      <div className="flex items-start gap-3">
                        <MemberAvatar member={member} self={self} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-small font-semibold text-studio-ink">
                            {member.name || member.email}
                            {self ? <span className="ml-1.5 text-caption font-normal text-studio-subtle">(you)</span> : null}
                          </p>
                          <p className="truncate text-caption text-studio-muted">{member.email}</p>
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <RoleBadge role={teamRoleOf(member)} />
                            <span className="text-caption text-studio-subtle">Joined {formatRelativeTime(member.dateJoined)}</span>
                          </div>
                        </div>
                        {self ? null : <div className="shrink-0">{rowMenu(member)}</div>}
                      </div>
                      {self ? null : roleControl(member, false, "w-full")}
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </Card>

        <Card as="aside" className="space-y-4">
          <CardHeader title="Access levels" headingLevel={3} description="What each role can open in the Studio." />
          <InsetBlock>
            <div className="flex items-center gap-2">
              <RoleBadge role="author" />
            </div>
            <p className="mt-2 text-caption text-studio-ink-soft">Blog posts only. No access to listings, site settings, or team management.</p>
          </InsetBlock>
          <InsetBlock>
            <div className="flex items-center gap-2">
              <RoleBadge role="admin" />
            </div>
            <p className="mt-2 text-caption text-studio-ink-soft">Full Studio access, including listings, site settings, and team management.</p>
          </InsetBlock>
          <p className="text-caption text-studio-muted">
            New members need an account on the site first. Ask them to sign up, then add the same email here.
          </p>
        </Card>
      </div>

      <FormDialog
        open={inviteOpen && hydrated}
        onClose={requestCloseInvite}
        title="Add team member"
        description="They need an account on the site first. Ask them to sign up, then enter the same email here."
        primaryLabel="Add to team"
        busy={grantAccess.isPending}
        primaryDisabled={grantAccess.isPending || !inviteEmail.trim()}
        onPrimary={() => void invite()}
        error={inviteError}
        size="sm"
      >
        <Field label="Email" htmlFor="team-invite-email">
          <Input
            id="team-invite-email"
            type="email"
            value={inviteEmail}
            onChange={(event) => {
              setInviteEmail(event.target.value);
              setInviteDirty(true);
              setInviteError(null);
            }}
            placeholder="name@example.com"
            data-autofocus
          />
        </Field>
        <Field label="Access level" htmlFor="team-invite-role">
          <StudioSelect
            id="team-invite-role"
            value={inviteRole}
            onChange={(event) => {
              setInviteRole(event.target.value as TeamRole);
              setInviteDirty(true);
            }}
          >
            {ROLE_OPTIONS}
          </StudioSelect>
        </Field>
      </FormDialog>

      <ConfirmDialog
        open={discardInvite}
        onClose={() => setDiscardInvite(false)}
        onConfirm={() => {
          setDiscardInvite(false);
          setInviteOpen(false);
          setInviteDirty(false);
          setInviteError(null);
        }}
        title="Discard invite?"
        confirmLabel="Discard"
        tone="danger"
      >
        <p>The email you typed will not be saved.</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={pendingRevoke !== null}
        onClose={() => setPendingRevoke(null)}
        onConfirm={() => void revoke()}
        title="Remove Studio access?"
        confirmLabel="Remove access"
        tone="danger"
        busy={revokeAccess.isPending}
        error={revokeError}
      >
        {pendingRevoke && (
          <p>
            <strong className="text-studio-ink">{pendingRevoke.email}</strong> keeps their
            account but can no longer open the Studio
            {pendingRevoke.isStaff ? " or use administrator tools" : ""}.
          </p>
        )}
      </ConfirmDialog>
    </div>
  );
}
