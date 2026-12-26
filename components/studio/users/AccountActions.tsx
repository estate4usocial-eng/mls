"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useReauthFetch } from "@/components/studio/ReauthProvider";
import { StudioButton } from "@/components/studio/StudioButton";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { StudioRowMenu, type StudioRowAction } from "@/components/studio/StudioRowMenu";
import { ConfirmDialog } from "@/components/ui/Dialogs";
import { Field, Input, Select } from "@/components/ui/Field";
import type { DeletionPreview } from "@/lib/api/studioUsers";
import type { UserAccountAction } from "@/lib/studio/actionGates";
import { isReauthCancelled } from "@/lib/studio/reauth";

const ROLE_LABEL: Record<string, string> = {
  admin: "admin",
  staff: "staff member",
  author: "author",
  member: "member",
};

const LABEL: Record<UserAccountAction, string> = {
  archive: "Archive account",
  restore: "Restore account",
  "permanent-delete": "Permanently delete…",
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

type Dialog = "archive" | "restore" | "permanent-delete" | null;

async function readError(response: Response, fallback: string): Promise<string> {
  const body = (await response.json().catch(() => null)) as { error?: unknown; detail?: unknown } | null;
  if (typeof body?.error === "string" && body.error) return body.error;
  if (typeof body?.detail === "string" && body.detail) return body.detail;
  return fallback;
}

/** Why the viewer may not take `action` on this account, or null. */
function refusal(preview: DeletionPreview, action: UserAccountAction): string | null {
  if (action === "archive") return preview.canArchive ? null : preview.archiveReason || "You can't archive this account.";
  if (action === "restore") return preview.canRestore ? null : preview.restoreReason || "You can't restore this account.";
  return preview.canPermanentlyDelete ? null : preview.permanentDeleteReason || "You can't delete this account.";
}

/**
 * Archive / Restore / Permanently delete for one account, as a row menu (users
 * list) or buttons (profile). `actions` is already filtered by the viewer's
 * permissions (`userAccountActions`), so a control they can't use never shows.
 * The server's own refusals (yourself, team accounts, the last Owner) come
 * from the delete preview: passed in on the profile, loaded on demand in the
 * list.
 */
export function UserAccountActions({
  id,
  name,
  actions,
  variant,
  preview: initialPreview = null,
  afterDelete = "refresh",
}: {
  id: number;
  name: string;
  actions: UserAccountAction[];
  variant: "menu" | "buttons";
  preview?: DeletionPreview | null;
  /** After a permanent delete: stay and refresh (list) or go back to the list (profile). */
  afterDelete?: "refresh" | "list";
}) {
  const router = useRouter();
  const feedback = useStudioFeedback();
  const [preview, setPreview] = useState<DeletionPreview | null>(initialPreview);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [loading, setLoading] = useState(false);

  if (actions.length === 0) return null;

  async function open(action: UserAccountAction) {
    let current = preview;
    if (!current) {
      setLoading(true);
      try {
        const response = await fetch(`/api/studio/users/${id}/delete-preview`, { cache: "no-store" });
        if (!response.ok) throw new Error(await readError(response, "Could not load this account."));
        current = (await response.json()) as DeletionPreview;
        setPreview(current);
      } catch (caught) {
        feedback.toast(caught instanceof Error ? caught.message : "Could not load this account.", { error: true });
        return;
      } finally {
        setLoading(false);
      }
    }
    const reason = refusal(current, action);
    if (reason) {
      feedback.toast(reason, { error: true });
      return;
    }
    setDialog(action);
  }

  function done(message: string, goToList = false) {
    setDialog(null);
    setPreview(null);
    feedback.toast(message);
    if (goToList) router.push("/studio/users");
    router.refresh();
  }

  const dialogs = preview ? (
    <>
      <ArchiveDialog
        open={dialog === "archive"}
        id={id}
        preview={preview}
        onClose={() => setDialog(null)}
        onDone={() => done(`${name}'s account is archived. You can restore it any time.`)}
      />
      <RestoreDialog
        open={dialog === "restore"}
        id={id}
        preview={preview}
        onClose={() => setDialog(null)}
        onDone={() => done(`${name}'s account is restored.`)}
      />
      {dialog === "permanent-delete" ? (
        <PermanentDeleteDialog
          id={id}
          preview={preview}
          onClose={() => setDialog(null)}
          onDone={(message) => done(message, afterDelete === "list")}
        />
      ) : null}
    </>
  ) : null;

  if (variant === "menu") {
    const menu: StudioRowAction[] = actions.map((action) => ({
      type: "button",
      label: LABEL[action],
      tone: action === "permanent-delete" ? "danger" : "default",
      onClick: () => void open(action),
    }));
    return (
      <>
        <StudioRowMenu label={`Account actions for ${name}`} actions={menu} />
        {dialogs}
      </>
    );
  }

  return (
    <>
      {actions.map((action) => (
        <StudioButton
          key={action}
          variant={action === "permanent-delete" ? "danger-outline" : "secondary"}
          size="md"
          loading={loading && dialog === null}
          onClick={() => void open(action)}
        >
          {LABEL[action]}
        </StudioButton>
      ))}
      {dialogs}
    </>
  );
}

function ArchiveDialog({
  open,
  id,
  preview,
  onClose,
  onDone,
}: {
  open: boolean;
  id: number;
  preview: DeletionPreview;
  onClose: () => void;
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function archive() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/studio/users/${id}/archive`, { method: "POST" });
      if (!response.ok) throw new Error(await readError(response, "Could not archive this account."));
      onDone();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not archive this account.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <ConfirmDialog
      open={open}
      onClose={() => {
        setError(null);
        onClose();
      }}
      onConfirm={() => void archive()}
      title="Archive this account?"
      confirmLabel="Archive account"
      busy={busy}
      error={error}
    >
      <div className="space-y-3">
        <p>
          <strong className="text-ink">{preview.name}</strong> can&apos;t sign in, their listings are hidden and alerts
          stop. Nothing is deleted; you can restore it any time.
        </p>
        {preview.liveListings > 0 ? (
          <p>{plural(preview.liveListings, "live listing")} will come off the site until you restore the account.</p>
        ) : null}
        {preview.isTeam ? <p>They lose access to Studio straight away.</p> : null}
      </div>
    </ConfirmDialog>
  );
}

function RestoreDialog({
  open,
  id,
  preview,
  onClose,
  onDone,
}: {
  open: boolean;
  id: number;
  preview: DeletionPreview;
  onClose: () => void;
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function restore() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/studio/users/${id}/restore`, { method: "POST" });
      if (!response.ok) throw new Error(await readError(response, "Could not restore this account."));
      onDone();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not restore this account.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <ConfirmDialog
      open={open}
      onClose={() => {
        setError(null);
        onClose();
      }}
      onConfirm={() => void restore()}
      title="Restore this account?"
      confirmLabel="Restore account"
      busy={busy}
      error={error}
    >
      <p>
        <strong className="text-ink">{preview.name}</strong> can sign in again, their listings return to the site and
        alerts start again.
      </p>
    </ConfirmDialog>
  );
}

/**
 * Erase an account for good. Their listings move to a team member chosen
 * here; a team account also needs its email typed out. The server asks for a
 * fresh two-step check (`reauth_required`), which opens the Re-confirm dialog
 * and retries once.
 */
function PermanentDeleteDialog({
  id,
  preview,
  onClose,
  onDone,
}: {
  id: number;
  preview: DeletionPreview;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const reauthFetch = useReauthFetch();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recipient, setRecipient] = useState<number | null>(
    preview.defaultRecipient ?? preview.recipients[0]?.id ?? null,
  );
  const [typed, setTyped] = useState("");

  const { name, email, isTeam, listings, liveListings, blogPosts, recipients, archived } = preview;
  const needsRecipient = listings > 0;
  const recipientName = recipients.find((r) => r.id === recipient)?.name ?? "the team member you choose";

  async function remove() {
    if (needsRecipient && !recipient) {
      setError("Choose who receives their listings.");
      return;
    }
    if (isTeam && typed.trim().toLowerCase() !== email.toLowerCase()) {
      setError(`Type ${email} exactly to confirm.`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await reauthFetch(`/api/studio/users/${id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transferTo: needsRecipient ? recipient : null, confirmEmail: isTeam ? typed.trim() : "" }),
      });
      if (!response.ok) throw new Error(await readError(response, "Could not delete this account."));
      const body = (await response.json().catch(() => null)) as { listingsMoved?: number; movedTo?: string | null } | null;
      const moved = body?.listingsMoved ?? 0;
      onDone(
        moved > 0
          ? `Account permanently deleted. ${plural(moved, "listing")} moved to ${body?.movedTo ?? recipientName}.`
          : "Account permanently deleted.",
      );
    } catch (caught) {
      // Closing the Re-confirm dialog is a choice, not an error.
      if (isReauthCancelled(caught)) return;
      setError(caught instanceof Error ? caught.message : "Could not delete this account.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <ConfirmDialog
      open
      onClose={onClose}
      onConfirm={() => void remove()}
      title={isTeam ? `Permanently delete this ${ROLE_LABEL[preview.role] ?? "team"} account?` : "Permanently delete this account?"}
      confirmLabel="Delete permanently"
      tone="danger"
      busy={busy}
      error={error}
    >
      <div className="space-y-4">
        <p
          role="note"
          className="rounded-control border border-negative/30 bg-negative-soft/40 px-3 py-2 font-semibold text-ink"
        >
          This can&apos;t be undone.
          {!archived && preview.canArchive ? (
            <span className="block font-normal text-ink-muted">
              To keep everything and be able to undo it, archive the account instead.
            </span>
          ) : null}
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong className="text-ink">{name}</strong>&apos;s account is erased now, with their saved homes, searches,
            alerts and notes.{isTeam ? " They lose access to Studio straight away." : ""}
          </li>
          {listings > 0 ? (
            <li>
              Their {plural(listings, "listing")}
              {liveListings > 0 ? ` (${liveListings} live)` : ""} move to{" "}
              <strong className="text-ink">{recipientName}</strong>
              {archived ? " and go back on the site." : " and stay on the site."}
            </li>
          ) : null}
          {blogPosts > 0 ? <li>Their {plural(blogPosts, "blog post")} stay published, without an author.</li> : null}
          <li>Inquiries they sent stay in your records.</li>
        </ul>

        {needsRecipient ? (
          recipients.length > 0 ? (
            <Field label="Move their listings to" htmlFor={`delete-${id}-recipient`}>
              <Select
                id={`delete-${id}-recipient`}
                value={recipient ?? ""}
                onChange={(event) => setRecipient(Number(event.target.value) || null)}
                disabled={busy}
              >
                {recipients.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}
                    {member.name !== member.email ? ` · ${member.email}` : ""}
                  </option>
                ))}
              </Select>
            </Field>
          ) : (
            <p className="text-caption text-negative">There&apos;s no other active team member to receive their listings.</p>
          )
        ) : null}

        {isTeam ? (
          <Field label={`Type ${email} to confirm`} htmlFor={`delete-${id}-confirm`}>
            <Input
              id={`delete-${id}-confirm`}
              type="email"
              autoComplete="off"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              placeholder={email}
              disabled={busy}
            />
          </Field>
        ) : null}
      </div>
    </ConfirmDialog>
  );
}
