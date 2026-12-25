"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Lock, Pencil, Plus, Trash2, Users } from "lucide-react";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { StudioButton } from "@/components/studio/StudioButton";
import { StudioSelect } from "@/components/studio/StudioSelect";
import { Banner, Card, PageHeader, StatusBadge } from "@/components/studio/ui";
import { ConfirmDialog, FormDialog } from "@/components/ui/Dialogs";
import { Field, Input, Textarea } from "@/components/ui/Field";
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
import { PermissionGrid, PermissionLegend } from "./PermissionGrid";
import { RolesBody } from "./skeletons";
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

function RoleKindBadge({ role }: { role: AccessRole }) {
  if (isOwnerRole(role)) {
    return (
      <StatusBadge tone="ink" dot={false}>
        Owner · full access
      </StatusBadge>
    );
  }
  if (role.is_system) return <StatusBadge dot={false}>Built-in</StatusBadge>;
  return (
    <StatusBadge tone="info" dot={false}>
      Custom
    </StatusBadge>
  );
}

function members(count: number) {
  return `${formatNumber(count)} ${count === 1 ? "member" : "members"}`;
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
  const router = useRouter();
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
  // Default to the first role that can actually be edited (the Owner role is locked).
  const selected =
    roleList.find((role) => role.key === selectedKey) ?? roleList.find((role) => !isOwnerRole(role)) ?? roleList[0] ?? null;

  const unsavedRoles = Object.keys(drafts);
  const anyDirty = unsavedRoles.length > 0;

  // Unsaved-changes guard: closing or reloading the tab, and links inside the app.
  useEffect(() => {
    if (!anyDirty) return;
    function onBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      // Older browsers need a value to show their prompt.
      event.returnValue = "";
    }
    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      event.preventDefault();
      event.stopPropagation();
      void feedback
        .confirm({
          title: "Leave without saving?",
          message: "You have unsaved permission changes. If you leave now, they'll be lost.",
          confirmLabel: "Leave without saving",
          destructive: true,
        })
        .then((leave) => {
          if (!leave) return;
          setDrafts({});
          router.push(`${url.pathname}${url.search}${url.hash}`);
        });
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [anyDirty, feedback, router]);

  if (catalogue.isPending || roles.isPending) {
    return (
      <div className="space-y-5">
        <Header editable={editable} onCreate={() => undefined} creating={false} />
        {tabs}
        <div role="status" aria-label="Loading roles">
          <RolesBody />
        </div>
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
  const changeCount = diff.added.length + diff.removed.length;
  const dirty = Boolean(selected) && !ownerSelected && !samePermissions(saved, current);
  const canEditCells = editable && !ownerSelected && !updateRole.isPending;
  const otherUnsaved = roleList.filter((role) => role.key !== selected?.key && drafts[role.key]);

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
        <Banner tone="info" title="You can view roles, but not change them">
          Only the Owner can change what a role allows. If someone needs different access, ask the Owner.
        </Banner>
      ) : null}

      <div className="grid items-start gap-5 lg:grid-cols-[18rem_minmax(0,1fr)]">
        {/* Role list */}
        <Card padded={false} as="aside" className="overflow-hidden lg:sticky lg:top-4">
          <div className="border-b border-studio-line px-4 py-3">
            <p className="text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-studio-muted">
              {roleList.length} {roleList.length === 1 ? "role" : "roles"}
            </p>
          </div>
          {roleList.length === 0 ? (
            <p className="px-4 py-6 text-small text-studio-muted">No roles yet.</p>
          ) : (
            <ul className="max-h-[26rem] space-y-0.5 overflow-y-auto p-1.5 lg:max-h-[calc(100vh-12rem)]" aria-label="Roles">
              {roleList.map((role) => {
                const active = role.key === selected?.key;
                const unsaved = Boolean(drafts[role.key]);
                return (
                  <li key={role.key}>
                    <button
                      type="button"
                      aria-current={active ? "true" : undefined}
                      onClick={() => {
                        setSaveError(null);
                        setSelectedKey(role.key);
                      }}
                      className={cn(
                        "flex w-full flex-col items-start gap-1 rounded-lg px-3 py-2.5 text-left transition-colors",
                        "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-studio-accent-dark",
                        active ? "bg-studio-accent-soft" : "hover:bg-studio-hover",
                      )}
                    >
                      <span className="flex w-full items-center gap-1.5 text-small font-semibold text-studio-ink">
                        <span className="min-w-0 truncate">{role.name}</span>
                        {isOwnerRole(role) ? <Lock className="h-3.5 w-3.5 shrink-0 text-studio-subtle" aria-label="Can't be changed" /> : null}
                        {role.is_system || isOwnerRole(role) ? null : (
                          <StatusBadge tone="info" dot={false} className="ml-auto h-5 shrink-0 px-2">
                            Custom
                          </StatusBadge>
                        )}
                      </span>
                      {role.description ? (
                        <span className="line-clamp-2 text-caption leading-snug text-studio-muted">{role.description}</span>
                      ) : null}
                      <span className="flex items-center gap-2 text-[0.6875rem] text-studio-subtle">
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3 w-3" aria-hidden />
                          {members(role.member_count)}
                        </span>
                        {unsaved ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-studio-warning">
                            <span className="h-1.5 w-1.5 rounded-full bg-studio-warning" aria-hidden />
                            Unsaved
                          </span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {/* Detail panel for the selected role */}
        {selected ? (
          <div className="min-w-0 space-y-3">
            <Card padded={false}>
              <div className="border-b border-studio-line px-[17px] py-4 sm:px-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <h2 className="flex flex-wrap items-center gap-2 text-[1.125rem] font-[650] leading-snug tracking-[-0.025em] text-studio-ink">
                      {selected.name}
                      <RoleKindBadge role={selected} />
                    </h2>
                    <p className="mt-1 text-small text-studio-muted">
                      {selected.description ||
                        (ownerSelected ? "Full access. Manages roles, permissions, security, audit logs and backups." : "No description yet.")}
                    </p>
                    <p className="mt-2 inline-flex items-center gap-1.5 text-caption text-studio-muted">
                      <Users className="h-3.5 w-3.5" aria-hidden />
                      {selected.member_count === 0
                        ? "No one has this role yet."
                        : `${members(selected.member_count)} ${selected.member_count === 1 ? "has" : "have"} this role.`}
                      {ownerSelected ? null : ` ${formatNumber(current.length)} permissions allowed.`}
                    </p>
                  </div>
                  {editable ? (
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <StudioButton variant="secondary" size="xs" onClick={openRename}>
                        <Pencil className="h-3.5 w-3.5" aria-hidden />
                        Edit name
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
                          Delete role
                        </StudioButton>
                      </span>
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="space-y-4 px-[17px] py-4 sm:px-6 sm:py-5">
                {ownerSelected ? (
                  <Banner tone="info" title="The Owner role can't be changed">
                    It always has every permission, so the Studio can never be left without someone in charge.
                  </Banner>
                ) : (
                  <PermissionLegend editable={canEditCells} />
                )}
                {otherUnsaved.length ? (
                  <Banner tone="warning">
                    You also have unsaved changes to {otherUnsaved.map((role) => role.name).join(", ")}. Open{" "}
                    {otherUnsaved.length === 1 ? "that role" : "each role"} to save or discard them.
                  </Banner>
                ) : null}
                <PermissionGrid
                  matrix={matrix}
                  caption={`Permissions for ${selected.name}`}
                  readOnly={!canEditCells}
                  lookOf={(code) => (ownerSelected || current.includes(code) ? "on" : "off")}
                  onToggle={
                    canEditCells
                      ? (code, row) => setDraft(selected.key, withViewRule(togglePermission(current, code), row, code), saved)
                      : undefined
                  }
                  onRow={canEditCells ? (row, on) => setDraft(selected.key, setRow(current, row, on), saved) : undefined}
                />
              </div>
            </Card>

            {dirty || saveError ? (
              <div
                className="sticky bottom-3 z-20 flex flex-wrap items-center gap-3 rounded-studio-card border border-studio-line bg-white/95 px-4 py-3 shadow-studio-pop backdrop-blur sm:px-5"
                role="region"
                aria-label="Unsaved changes"
              >
                <p className="min-w-0 flex-1 text-small text-studio-ink-soft">
                  {saveError ? (
                    <span role="alert" className="font-semibold text-studio-danger">
                      {saveError}
                    </span>
                  ) : (
                    <>
                      <strong className="text-studio-ink">
                        {changeCount} unsaved {changeCount === 1 ? "change" : "changes"}
                      </strong>{" "}
                      to {selected.name}
                      {selected.member_count
                        ? ` · affects ${formatNumber(selected.member_count)} ${selected.member_count === 1 ? "person" : "people"}`
                        : ""}
                    </>
                  )}
                </p>
                <StudioButton variant="secondary" size="sm" onClick={() => discard(selected.key)} disabled={updateRole.isPending || !dirty}>
                  Discard
                </StudioButton>
                <StudioButton variant="primary" size="sm" loading={updateRole.isPending} disabled={!dirty} onClick={() => void save()}>
                  Save changes
                </StudioButton>
              </div>
            ) : null}
          </div>
        ) : (
          <Card>
            <p className="text-small text-studio-muted">Choose a role on the left to see what it allows.</p>
          </Card>
        )}
      </div>

      {hydrated ? (
        <>
          <FormDialog
            open={createOpen}
            onClose={() => setCreateOpen(false)}
            title="New role"
            description="Name it after the job. You'll choose its permissions next."
            primaryLabel="Create role"
            busy={createRole.isPending}
            primaryDisabled={createRole.isPending || !createName.trim()}
            onPrimary={() => void submitCreate()}
            error={createError}
            size="sm"
          >
            <Field label="Role name" htmlFor="role-create-name" required>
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
            <Field label="Description (optional)" htmlFor="role-create-description" hint="One line on what people with this role do.">
              <Textarea
                id="role-create-description"
                size="sm"
                value={createDescription}
                onChange={(event) => setCreateDescription(event.target.value)}
                placeholder="e.g. Writes and publishes blog posts"
              />
            </Field>
            <Field label="Copy permissions from" htmlFor="role-create-from" hint="A quick start. You can change every permission afterwards.">
              <StudioSelect id="role-create-from" value={createFrom} onChange={(event) => setCreateFrom(event.target.value)}>
                <option value="">Start with no permissions</option>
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
            title="Edit role name and description"
            primaryLabel="Save"
            busy={updateRole.isPending}
            primaryDisabled={updateRole.isPending || !renameName.trim()}
            onPrimary={() => void submitRename()}
            error={renameError}
            size="sm"
          >
            <Field label="Role name" htmlFor="role-rename-name" required>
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
            <Field label="Description (optional)" htmlFor="role-rename-description">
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
        title={`Delete the ${selected?.name ?? ""} role?`}
        confirmLabel="Delete role"
        tone="danger"
        busy={deleteRole.isPending}
        error={deleteError}
      >
        <p>No one has this role, so no one loses access. This can&apos;t be undone, and it&apos;s recorded in the audit log.</p>
      </ConfirmDialog>
    </div>
  );
}

function Header({ editable, onCreate, creating }: { editable: boolean; onCreate: () => void; creating: boolean }) {
  return (
    <PageHeader
      eyebrow="Security"
      title="Roles and permissions"
      description="A role is a set of permissions. Each person has one role, which decides what they can see and do. Only the Owner can change roles."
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
