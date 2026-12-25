"use client";

import { useMemo, useState, type ReactNode } from "react";
import { KeyRound, Lock, Pencil, Plus, Trash2 } from "lucide-react";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { StudioButton } from "@/components/studio/StudioButton";
import { StudioSelect } from "@/components/studio/StudioSelect";
import { Banner, Card, CardHeader, PageHeader, StatusBadge } from "@/components/studio/ui";
import { ConfirmDialog, FormDialog } from "@/components/ui/Dialogs";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { Skeleton } from "@/components/ui/States";
import { useAccessCatalogue, useAccessRoles, useCreateRole, useDeleteRole, useUpdateRole } from "@/lib/queries/access";
import { OWNER_ROLE_KEY, type AccessRole } from "@/lib/studio/access";
import { isReauthCancelled } from "@/lib/studio/reauth";
import {
  buildMatrix,
  diffPermissions,
  normalizePermissions,
  onlyKnown,
  samePermissions,
  setRow,
  togglePermission,
  withViewRule,
} from "@/lib/studio/accessMatrix";
import { cn } from "@/lib/utils/cn";
import { formatNumber } from "@/lib/utils/format";
import { useHydrated } from "./useHydrated";
import { PermissionGrid } from "./PermissionGrid";
import { QueryErrorBanner, type SecurityViewer } from "./shared";

function isOwnerRole(role: Pick<AccessRole, "key" | "is_owner">) {
  return role.is_owner || role.key === OWNER_ROLE_KEY;
}

/** Why a role can't be deleted, or null when it can. */
function deleteBlocker(role: AccessRole): string | null {
  if (isOwnerRole(role) || role.is_system) return "Built-in roles can't be deleted.";
  if (role.member_count > 0) return "Move its members to another role first.";
  return null;
}

function MatrixSkeleton() {
  return (
    <div role="status" aria-label="Loading roles" className="grid items-start gap-5 xl:grid-cols-[17rem_minmax(0,1fr)]">
      <Card className="space-y-2">
        {Array.from({ length: 7 }).map((_, index) => (
          <Skeleton key={index} className="h-12 w-full" />
        ))}
      </Card>
      <Card className="space-y-2">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-4 w-80 max-w-full" />
        {Array.from({ length: 9 }).map((_, index) => (
          <Skeleton key={index} className="h-10 w-full" />
        ))}
      </Card>
    </div>
  );
}

export function RolesMatrix({
  viewer,
  tabs,
}: {
  viewer: SecurityViewer;
  /** Section tabs, rendered under the page title. */
  tabs?: ReactNode;
}) {
  const feedback = useStudioFeedback();
  const hydrated = useHydrated();
  const catalogue = useAccessCatalogue(viewer.id);
  const roles = useAccessRoles(viewer.id);
  const updateRole = useUpdateRole(viewer.id);
  const createRole = useCreateRole(viewer.id);
  const deleteRole = useDeleteRole(viewer.id);
  const editable = viewer.isOwner;

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  /** Unsaved permission edits, per role key. */
  const [drafts, setDrafts] = useState<Record<string, string[]>>({});
  const [saveError, setSaveError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [createName, setCreateName] = useState("");
  const [createDescription, setCreateDescription] = useState("");
  const [createFrom, setCreateFrom] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);

  const [renameOpen, setRenameOpen] = useState(false);
  const [renameName, setRenameName] = useState("");
  const [renameDescription, setRenameDescription] = useState("");
  const [renameError, setRenameError] = useState<string | null>(null);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const matrix = useMemo(() => (catalogue.data ? buildMatrix(catalogue.data) : null), [catalogue.data]);
  const roleList = useMemo(() => roles.data ?? [], [roles.data]);
  // Default to the first role that can actually be edited (the Owner row is locked).
  const selected =
    roleList.find((role) => role.key === selectedKey) ?? roleList.find((role) => !isOwnerRole(role)) ?? roleList[0] ?? null;

  if (catalogue.isPending || roles.isPending) {
    return (
      <div className="space-y-5">
        <Header editable={editable} onCreate={() => undefined} creating={false} />
        {tabs}
        <MatrixSkeleton />
      </div>
    );
  }
  if (catalogue.isError || roles.isError || !matrix) {
    return (
      <div className="space-y-5">
        <Header editable={false} onCreate={() => undefined} creating={false} />
        {tabs}
        <QueryErrorBanner
          title="Couldn't load roles"
          error={catalogue.error ?? roles.error}
          onRetry={() => {
            void catalogue.refetch();
            void roles.refetch();
          }}
        />
      </div>
    );
  }

  const ownerSelected = selected ? isOwnerRole(selected) : false;
  const saved = selected ? normalizePermissions(selected.permissions) : [];
  const current = selected ? (drafts[selected.key] ?? saved) : [];
  const diff = diffPermissions(saved, current);
  const dirty = Boolean(selected) && !ownerSelected && !samePermissions(saved, current);
  const canEditCells = editable && !ownerSelected && !updateRole.isPending;

  function setDraft(roleKey: string, next: string[], savedList: string[]) {
    setSaveError(null);
    setDrafts((all) => {
      const copy = { ...all };
      if (samePermissions(next, savedList)) delete copy[roleKey];
      else copy[roleKey] = next;
      return copy;
    });
  }

  function discard(roleKey: string) {
    setSaveError(null);
    setDrafts((all) => {
      const copy = { ...all };
      delete copy[roleKey];
      return copy;
    });
  }

  async function save() {
    if (!selected || !matrix) return;
    setSaveError(null);
    try {
      await updateRole.mutateAsync({ key: selected.key, patch: { permissions: onlyKnown(current, matrix) } });
      discard(selected.key);
      feedback.toast(`${selected.name} saved.`);
    } catch (error) {
      // Closing the "confirm it's you" dialog is a choice, not a failure.
      if (isReauthCancelled(error)) return;
      setSaveError(error instanceof Error ? error.message : "Could not save the role.");
    }
  }

  function openCreate() {
    setCreateName("");
    setCreateDescription("");
    setCreateFrom("");
    setCreateError(null);
    setCreateOpen(true);
  }

  async function submitCreate() {
    const name = createName.trim();
    if (!name) {
      setCreateError("Give the role a name.");
      return;
    }
    const source = roleList.find((role) => role.key === createFrom);
    setCreateError(null);
    try {
      const role = await createRole.mutateAsync({
        name,
        description: createDescription.trim(),
        permissions: source && matrix ? onlyKnown(source.permissions, matrix) : [],
      });
      setCreateOpen(false);
      if (role?.key) setSelectedKey(role.key);
      feedback.toast(`${role?.name ?? name} created.`);
    } catch (error) {
      if (isReauthCancelled(error)) return;
      setCreateError(error instanceof Error ? error.message : "Could not create the role.");
    }
  }

  function openRename() {
    if (!selected) return;
    setRenameName(selected.name);
    setRenameDescription(selected.description);
    setRenameError(null);
    setRenameOpen(true);
  }

  async function submitRename() {
    if (!selected) return;
    const name = renameName.trim();
    if (!name) {
      setRenameError("Give the role a name.");
      return;
    }
    setRenameError(null);
    try {
      await updateRole.mutateAsync({ key: selected.key, patch: { name, description: renameDescription.trim() } });
      setRenameOpen(false);
      feedback.toast("Role details saved.");
    } catch (error) {
      if (isReauthCancelled(error)) return;
      setRenameError(error instanceof Error ? error.message : "Could not save the role.");
    }
  }

  async function submitDelete() {
    if (!selected) return;
    setDeleteError(null);
    try {
      await deleteRole.mutateAsync(selected.key);
      discard(selected.key);
      setDeleteOpen(false);
      setSelectedKey(null);
      feedback.toast(`${selected.name} deleted.`);
    } catch (error) {
      if (isReauthCancelled(error)) return;
      setDeleteError(error instanceof Error ? error.message : "Could not delete the role.");
    }
  }

  const blocker = selected ? deleteBlocker(selected) : null;

  return (
    <div className="space-y-5">
      <Header editable={editable} onCreate={openCreate} creating={createRole.isPending} />
      {tabs}

      {!editable ? (
        <Banner tone="info" title="Read only">
          Only the Owner can change roles and their permissions. Ask an Owner if someone needs different access.
        </Banner>
      ) : null}

      <div className="grid items-start gap-5 xl:grid-cols-[17rem_minmax(0,1fr)]">
        {/* Role list */}
        <Card padded={false} as="aside" className="overflow-hidden">
          <p className="border-b border-studio-line px-4 py-3 text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-studio-muted">
            {roleList.length} {roleList.length === 1 ? "role" : "roles"}
          </p>
          {roleList.length === 0 ? (
            <p className="px-4 py-6 text-small text-studio-muted">No roles yet.</p>
          ) : (
            <ul className="max-h-[32rem] overflow-y-auto p-1.5 xl:max-h-none" role="listbox" aria-label="Roles">
              {roleList.map((role) => {
                const active = role.key === selected?.key;
                const unsaved = Boolean(drafts[role.key]);
                return (
                  <li key={role.key} role="option" aria-selected={active}>
                    <button
                      type="button"
                      onClick={() => {
                        setSaveError(null);
                        setSelectedKey(role.key);
                      }}
                      className={cn(
                        "flex w-full items-start gap-2.5 rounded-lg px-3 py-2.5 text-left transition-colors",
                        active ? "bg-studio-accent-soft" : "hover:bg-studio-hover",
                      )}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 text-small font-semibold text-studio-ink">
                          <span className="truncate">{role.name}</span>
                          {isOwnerRole(role) ? <Lock className="h-3.5 w-3.5 shrink-0 text-studio-subtle" aria-label="Locked" /> : null}
                          {unsaved ? <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-studio-warning" aria-label="Unsaved changes" /> : null}
                        </span>
                        <span className="mt-0.5 block text-caption text-studio-muted">
                          {formatNumber(role.member_count)} {role.member_count === 1 ? "member" : "members"} ·{" "}
                          {isOwnerRole(role) ? "every permission" : `${formatNumber(role.permissions.length)} permissions`}
                        </span>
                      </span>
                      {role.is_system ? null : (
                        <StatusBadge tone="info" dot={false} className="shrink-0">
                          Custom
                        </StatusBadge>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {/* Matrix for the selected role */}
        {selected ? (
          <Card padded={false} className="overflow-hidden">
            <div className="border-b border-studio-line px-[17px] py-4 sm:px-6">
              <CardHeader
                title={
                  <span className="inline-flex flex-wrap items-center gap-2">
                    {selected.name}
                    {ownerSelected ? (
                      <StatusBadge tone="ink" dot={false}>
                        Full access
                      </StatusBadge>
                    ) : selected.is_system ? (
                      <StatusBadge dot={false}>Built-in</StatusBadge>
                    ) : (
                      <StatusBadge tone="info" dot={false}>
                        Custom
                      </StatusBadge>
                    )}
                  </span>
                }
                description={
                  selected.description ||
                  (ownerSelected ? "Full access. Manages roles, permissions, security, audit logs and backups." : undefined)
                }
                actions={
                  editable ? (
                    <>
                      <StudioButton variant="secondary" size="xs" onClick={openRename}>
                        <Pencil className="h-3.5 w-3.5" aria-hidden />
                        Rename
                      </StudioButton>
                      <span title={blocker ?? undefined}>
                        <StudioButton
                          variant="danger-outline"
                          size="xs"
                          disabled={Boolean(blocker)}
                          onClick={() => {
                            setDeleteError(null);
                            setDeleteOpen(true);
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden />
                          Delete
                        </StudioButton>
                      </span>
                    </>
                  ) : undefined
                }
              />
              <p className="mt-2 text-caption text-studio-muted">
                {formatNumber(selected.member_count)} {selected.member_count === 1 ? "member has" : "members have"} this role.
                {ownerSelected
                  ? " The Owner role always holds every permission and can't be changed."
                  : editable
                    ? " Turning on any action also turns on View for that module; turning View off clears the row."
                    : ""}
              </p>
            </div>

            <PermissionGrid
              matrix={matrix}
              caption={`Permissions for ${selected.name}`}
              readOnly={!canEditCells}
              lockedNote={ownerSelected ? "Locked: Owner" : undefined}
              lookOf={(code) => (ownerSelected || current.includes(code) ? "on" : "off")}
              onToggle={
                canEditCells
                  ? (code, row) => setDraft(selected.key, withViewRule(togglePermission(current, code), row, code), saved)
                  : undefined
              }
              onRow={canEditCells ? (row, on) => setDraft(selected.key, setRow(current, row, on), saved) : undefined}
            />

            {dirty || saveError ? (
              <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-studio-line bg-white/95 px-[17px] py-3 backdrop-blur sm:px-6">
                <p className="min-w-0 flex-1 text-small text-studio-ink-soft">
                  {saveError ? (
                    <span role="alert" className="font-semibold text-studio-danger">
                      {saveError}
                    </span>
                  ) : (
                    <>
                      <strong className="text-studio-ink">Unsaved changes:</strong>{" "}
                      <span className="text-studio-success">+{diff.added.length}</span>{" "}
                      <span className="text-studio-danger">−{diff.removed.length}</span>
                      {selected.member_count ? ` · affects ${formatNumber(selected.member_count)} ${selected.member_count === 1 ? "person" : "people"}` : ""}
                    </>
                  )}
                </p>
                <StudioButton variant="secondary" size="sm" onClick={() => discard(selected.key)} disabled={updateRole.isPending || !dirty}>
                  Discard
                </StudioButton>
                <StudioButton variant="primary" size="sm" loading={updateRole.isPending} disabled={!dirty} onClick={() => void save()}>
                  Save role
                </StudioButton>
              </div>
            ) : null}
          </Card>
        ) : (
          <Card>
            <p className="text-small text-studio-muted">Choose a role to see its permissions.</p>
          </Card>
        )}
      </div>

      {hydrated ? (
        <>
          <FormDialog
            open={createOpen}
            onClose={() => setCreateOpen(false)}
            title="New role"
            description="Name it after the job, then pick its permissions in the grid."
            primaryLabel="Create role"
            busy={createRole.isPending}
            primaryDisabled={createRole.isPending || !createName.trim()}
            onPrimary={() => void submitCreate()}
            error={createError}
            size="sm"
          >
            <Field label="Name" htmlFor="role-create-name" required>
              <Input
                id="role-create-name"
                value={createName}
                maxLength={80}
                onChange={(event) => {
                  setCreateName(event.target.value);
                  setCreateError(null);
                }}
                placeholder="e.g. Content Editor"
                data-autofocus
              />
            </Field>
            <Field label="Description" htmlFor="role-create-description">
              <Textarea
                id="role-create-description"
                size="sm"
                value={createDescription}
                onChange={(event) => setCreateDescription(event.target.value)}
                placeholder="What this person does"
              />
            </Field>
            <Field label="Start from" htmlFor="role-create-from" hint="Copies that role's permissions. You can change them after.">
              <StudioSelect id="role-create-from" value={createFrom} onChange={(event) => setCreateFrom(event.target.value)}>
                <option value="">No permissions</option>
                {roleList
                  .filter((role) => !isOwnerRole(role))
                  .map((role) => (
                    <option key={role.key} value={role.key}>
                      {role.name}
                    </option>
                  ))}
              </StudioSelect>
            </Field>
          </FormDialog>

          <FormDialog
            open={renameOpen}
            onClose={() => setRenameOpen(false)}
            title="Role details"
            primaryLabel="Save"
            busy={updateRole.isPending}
            primaryDisabled={updateRole.isPending || !renameName.trim()}
            onPrimary={() => void submitRename()}
            error={renameError}
            size="sm"
          >
            <Field label="Name" htmlFor="role-rename-name" required>
              <Input
                id="role-rename-name"
                value={renameName}
                maxLength={80}
                onChange={(event) => {
                  setRenameName(event.target.value);
                  setRenameError(null);
                }}
                data-autofocus
              />
            </Field>
            <Field label="Description" htmlFor="role-rename-description">
              <Textarea
                id="role-rename-description"
                size="sm"
                value={renameDescription}
                onChange={(event) => setRenameDescription(event.target.value)}
              />
            </Field>
          </FormDialog>
        </>
      ) : null}

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => void submitDelete()}
        title="Delete this role?"
        confirmLabel="Delete role"
        tone="danger"
        busy={deleteRole.isPending}
        error={deleteError}
      >
        <p>
          <strong className="text-studio-ink">{selected?.name}</strong> has no members and will be removed. This is
          recorded in the audit log.
        </p>
      </ConfirmDialog>
    </div>
  );
}

function Header({ editable, onCreate, creating }: { editable: boolean; onCreate: () => void; creating: boolean }) {
  return (
    <PageHeader
      eyebrow="Security"
      title="Roles and permissions"
      description="What each role can see and do in the Studio, module by module."
      meta={
        <span className="inline-flex items-center gap-1.5 text-caption text-studio-muted">
          <KeyRound className="h-3.5 w-3.5" aria-hidden />
          The backend checks every permission on every request.
        </span>
      }
      actions={
        editable ? (
          <StudioButton variant="primary" size="sm" onClick={onCreate} loading={creating}>
            <Plus className="h-4 w-4" aria-hidden />
            New role
          </StudioButton>
        ) : undefined
      }
    />
  );
}
