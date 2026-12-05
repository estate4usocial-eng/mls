"use client";

import { useEffect, useState } from "react";
import {
  StudioAlert,
  StudioBanner,
  studioTable,
  studioTableWrap,
  studioTd,
  studioTh,
  studioTr,
} from "@/components/studio/chrome";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { StudioAvatar, StudioMetaTag, StudioRowMenu } from "@/components/studio/StudioRowMenu";
import { StudioSelect } from "@/components/studio/StudioSelect";
import { ConfirmDialog, FormDialog } from "@/components/ui/Dialogs";
import { StudioButton } from "@/components/studio/StudioButton";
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

  const [members, setMembers] = useState(initialMembers);
  const [error, setError] = useState<string | null>(null);
  const [pendingRevoke, setPendingRevoke] = useState<TeamMember | null>(null);
  const [revokeError, setRevokeError] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<TeamRole>("author");
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteDirty, setInviteDirty] = useState(false);
  const [discardInvite, setDiscardInvite] = useState(false);

  useEffect(() => {
    if (openInviteOnMount) setInviteOpen(true);
  }, [openInviteOnMount]);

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

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <StudioButton type="button" variant="primary" size="sm" onClick={openInvite}>
          + Add team member
        </StudioButton>
      </div>

      {justAdded ? (
        <StudioBanner tone="success" title="Team member added">
          You can change their access below.
        </StudioBanner>
      ) : null}
      {error ? <StudioAlert>{error}</StudioAlert> : null}

      <div className={studioTableWrap}>
        <table className={cn(studioTable, "min-w-[40rem]")}>
          <thead>
            <tr>
              <th scope="col" className={studioTh}>
                Member
              </th>
              <th scope="col" className={studioTh}>
                Access
              </th>
              <th scope="col" className={studioTh}>
                Joined
              </th>
              <th scope="col" className={studioTh}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {members.length === 0 ? (
              <tr>
                <td colSpan={4} className={cn(studioTd, "py-10")}>
                  <div className="mx-auto flex max-w-sm flex-col items-center text-center">
                    <p className="text-small font-medium text-studio-ink">No team members yet</p>
                    <p className="mt-1 text-caption text-studio-muted">Use + Add team member above to invite someone.</p>
                  </div>
                </td>
              </tr>
            ) : (
              members.map((member) => {
                const self = member.id === currentUserId;
                const currentRole = teamRoleOf(member);
                return (
                  <tr key={member.id} className={studioTr}>
                    <td className={studioTd}>
                      <div className="flex items-center gap-2.5">
                        <StudioAvatar name={member.name || member.email} />
                        <div className="min-w-0">
                          <span className="studio-cell-title">
                            {member.name}
                            {self ? <span className="ml-1.5 text-caption font-normal text-ink-subtle">(you)</span> : null}
                          </span>
                          <p className="studio-cell-meta">{member.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className={studioTd}>
                      {self ? (
                        <StudioMetaTag>{ROLE_LABEL[currentRole]}</StudioMetaTag>
                      ) : (
                        <StudioSelect
                          aria-label={`Access level for ${member.email}`}
                          value={currentRole}
                          disabled={busy}
                          onChange={(event) => void changeRole(member, event.target.value as TeamRole)}
                          className="min-w-[12rem]"
                        >
                          <option value="author">Writer — blog only</option>
                          <option value="admin">Administrator — full Studio</option>
                        </StudioSelect>
                      )}
                    </td>
                    <td className={cn(studioTd, "whitespace-nowrap text-ink-muted")}>
                      {formatRelativeTime(member.dateJoined)}
                    </td>
                    <td className={studioTd}>
                      {self ? (
                        <span className="block text-right text-caption text-ink-subtle">—</span>
                      ) : (
                        <StudioRowMenu
                          label={`Actions for ${member.email}`}
                          actions={[
                            {
                              type: "button",
                              label: "Remove access",
                              tone: "danger",
                              onClick: () => {
                                setRevokeError(null);
                                setPendingRevoke(member);
                              },
                            },
                          ]}
                        />
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <FormDialog
        open={inviteOpen}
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
        <label htmlFor="team-invite-email" className="block text-small font-medium text-ink">
          Email
          <input
            id="team-invite-email"
            type="email"
            value={inviteEmail}
            onChange={(event) => {
              setInviteEmail(event.target.value);
              setInviteDirty(true);
              setInviteError(null);
            }}
            placeholder="name@example.com"
            className="mt-1.5 w-full rounded-control border border-line bg-surface px-3 py-2 font-normal text-small text-ink"
            data-autofocus
          />
        </label>
        <label htmlFor="team-invite-role" className="block text-small font-medium text-ink">
          Access level
          <StudioSelect
            id="team-invite-role"
            className="mt-1.5"
            value={inviteRole}
            onChange={(event) => {
              setInviteRole(event.target.value as TeamRole);
              setInviteDirty(true);
            }}
          >
            <option value="author">Writer — blog only</option>
            <option value="admin">Administrator — full Studio</option>
          </StudioSelect>
        </label>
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
            <strong className="text-ink">{pendingRevoke.email}</strong> keeps their
            account but can no longer open the Studio
            {pendingRevoke.isStaff ? " or use administrator tools" : ""}.
          </p>
        )}
      </ConfirmDialog>
    </div>
  );
}
