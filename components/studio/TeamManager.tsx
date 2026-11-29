"use client";

import { useState } from "react";
import {
  StudioAlert,
  StudioBanner,
  studioFilter,
  studioTable,
  studioTableWrap,
  studioTd,
  studioTh,
} from "@/components/studio/chrome";
import { useStudioFeedback } from "@/components/studio/StudioPolarisProvider";
import { StudioAvatar, StudioMetaTag, StudioRowMenu } from "@/components/studio/StudioRowMenu";
import { ConfirmDialog } from "@/components/ui/Dialogs";
import { LinkButton } from "@/components/ui/Button";
import { teamRoleOf, type TeamMember, type TeamRole } from "@/lib/api/studio";
import {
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
}: {
  members: TeamMember[];
  currentUserId: number;
  justAdded?: boolean;
}) {
  const feedback = useStudioFeedback();
  const updateRole = useUpdateStudioRole();
  const revokeAccess = useRevokeStudioAccess();
  const busy = updateRole.isPending || revokeAccess.isPending;

  const [members, setMembers] = useState(initialMembers);
  const [error, setError] = useState<string | null>(null);
  const [pendingRevoke, setPendingRevoke] = useState<TeamMember | null>(null);
  const [revokeError, setRevokeError] = useState<string | null>(null);

  function upsertMember(member: TeamMember) {
    setMembers((current) => {
      const without = current.filter((row) => row.id !== member.id);
      return [...without, member].sort((a, b) => Number(b.isStaff) - Number(a.isStaff) || a.email.localeCompare(b.email));
    });
  }

  async function changeRole(member: TeamMember, next: TeamRole) {
    if (teamRoleOf(member) === next) return;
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

  return (
    <div className="space-y-3">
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
                <td colSpan={4} className={cn(studioTd, "py-8 text-center text-ink-muted")}>
                  No team members yet.{" "}
                  <LinkButton href="/studio/team/new" variant="secondary" size="sm" className="ml-1 align-middle">
                    Add team member
                  </LinkButton>
                </td>
              </tr>
            ) : (
              members.map((member) => {
                const self = member.id === currentUserId;
                const currentRole = teamRoleOf(member);
                return (
                  <tr key={member.id}>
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
                        <select
                          aria-label={`Access level for ${member.email}`}
                          value={currentRole}
                          disabled={busy}
                          onChange={(event) => void changeRole(member, event.target.value as TeamRole)}
                          className={cn(studioFilter, "disabled:opacity-60")}
                        >
                          <option value="author">Writer — blog only</option>
                          <option value="admin">Administrator — full Studio</option>
                        </select>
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
