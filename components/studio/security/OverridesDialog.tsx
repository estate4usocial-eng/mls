"use client";

import { useMemo, useState } from "react";
import { StudioButton } from "@/components/studio/StudioButton";
import { Banner } from "@/components/studio/ui";
import { Modal } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/States";
import { useAccessCatalogue, useUpdateMember } from "@/lib/queries/access";
import { memberName, type AccessMember, type AccessRole } from "@/lib/studio/access";
import { isReauthCancelled } from "@/lib/studio/reauth";
import {
  buildMatrix,
  effectivePermissions,
  onlyKnown,
  overrideState,
  sameOverrides,
  toggleOverride,
  type Overrides,
} from "@/lib/studio/accessMatrix";
import { formatNumber } from "@/lib/utils/format";
import { OverrideLegend, PermissionGrid } from "./PermissionGrid";
import { QueryErrorBanner, RoleBadge, type SecurityViewer } from "./shared";

/**
 * Owner-only: per-person overrides on top of their role. A cell the role
 * grants can be revoked for this person; any other cell can be granted.
 */
export function OverridesDialog({
  viewer,
  member,
  roles,
  onClose,
  onSaved,
}: {
  viewer: SecurityViewer;
  member: AccessMember;
  roles: AccessRole[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const catalogue = useAccessCatalogue(viewer.id);
  const update = useUpdateMember(viewer.id);
  const initial: Overrides = useMemo(
    () => ({ granted: [...member.granted].sort(), revoked: [...member.revoked].sort() }),
    [member.granted, member.revoked],
  );
  const [draft, setDraft] = useState<Overrides>(initial);
  const [error, setError] = useState<string | null>(null);

  const role = roles.find((item) => item.key === member.role?.key) ?? null;
  const rolePermissions = useMemo(() => role?.permissions ?? [], [role]);
  const matrix = useMemo(() => (catalogue.data ? buildMatrix(catalogue.data) : null), [catalogue.data]);
  const dirty = !sameOverrides(draft, initial);
  const effective = effectivePermissions(rolePermissions, draft);

  function close() {
    if (!update.isPending) onClose();
  }

  async function save() {
    if (!matrix) return;
    setError(null);
    try {
      await update.mutateAsync({
        memberId: member.id,
        patch: { granted: onlyKnown(draft.granted, matrix), revoked: onlyKnown(draft.revoked, matrix) },
      });
      onSaved();
    } catch (caught) {
      // Closing the "confirm it's you" dialog is a choice, not a failure.
      if (isReauthCancelled(caught)) return;
      setError(caught instanceof Error ? caught.message : "Could not save these permissions.");
    }
  }

  return (
    <Modal
      open
      onClose={close}
      size="full"
      title={`Individual permissions · ${memberName(member)}`}
      description="Start from their role, then grant or revoke single permissions for this person only."
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <StudioButton
            type="button"
            variant="ghost"
            size="sm"
            className="mr-auto"
            disabled={update.isPending || (draft.granted.length === 0 && draft.revoked.length === 0)}
            onClick={() => setDraft({ granted: [], revoked: [] })}
          >
            Reset to role
          </StudioButton>
          <StudioButton type="button" variant="secondary" size="sm" onClick={close} disabled={update.isPending}>
            Cancel
          </StudioButton>
          <StudioButton
            type="button"
            variant="primary"
            size="sm"
            loading={update.isPending}
            disabled={!dirty || !matrix || !role}
            onClick={() => void save()}
          >
            Save permissions
          </StudioButton>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-small text-studio-ink-soft">
          <span className="inline-flex items-center gap-2">
            Role <RoleBadge role={member.role} />
          </span>
          <span>
            <strong className="text-studio-success">+{draft.granted.length}</strong> granted
          </span>
          <span>
            <strong className="text-studio-danger">−{draft.revoked.length}</strong> revoked
          </span>
          <span>
            <strong className="tabular-nums text-studio-ink">{formatNumber(effective.length)}</strong> permissions in effect
          </span>
          {dirty ? <span className="text-caption font-semibold text-studio-warning">Unsaved changes</span> : null}
        </div>

        {!role ? (
          <Banner tone="warning" title="Role not found">
            Their role isn&apos;t in the roles list, so the grid can&apos;t show what it grants. Reload the page and try again.
          </Banner>
        ) : null}

        <OverrideLegend />

        {catalogue.isPending ? (
          <div className="space-y-2" role="status" aria-label="Loading permissions">
            {Array.from({ length: 8 }).map((_, index) => (
              <Skeleton key={index} className="h-10 w-full" />
            ))}
          </div>
        ) : catalogue.isError || !matrix ? (
          <QueryErrorBanner title="Couldn't load the permission list" error={catalogue.error} onRetry={() => void catalogue.refetch()} />
        ) : (
          <div className="overflow-hidden rounded-studio-card border border-studio-line bg-white">
            <PermissionGrid
              matrix={matrix}
              caption={`Permissions for ${memberName(member)}`}
              readOnly={!role || update.isPending}
              lookOf={(code) => overrideState(rolePermissions, draft, code)}
              onToggle={(code) => {
                setError(null);
                setDraft((current) => toggleOverride(rolePermissions, current, code));
              }}
            />
          </div>
        )}

        {error ? (
          <p role="alert" className="rounded-control border border-negative/30 bg-negative-soft/40 px-3 py-2 text-caption text-ink">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
