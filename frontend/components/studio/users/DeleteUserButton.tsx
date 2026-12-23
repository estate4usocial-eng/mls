"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { StudioButton } from "@/components/studio/StudioButton";
import { ConfirmDialog } from "@/components/ui/Dialogs";
import { Field, Input, Select } from "@/components/ui/Field";
import type { DeletionPreview } from "@/lib/api/studioUsers";

const ROLE_LABEL: Record<string, string> = {
  admin: "admin",
  staff: "staff member",
  author: "author",
  member: "member",
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * Erase an account from its Studio profile (shown only when the server says
 * this viewer may). Their listings move to a team member chosen here; a team
 * account also needs its email typed out. The server records every deletion.
 */
export function DeleteUserButton({ id, preview }: { id: number; preview: DeletionPreview }) {
  const router = useRouter();
  const feedback = useStudioFeedback();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recipient, setRecipient] = useState<number | null>(
    preview.defaultRecipient ?? preview.recipients[0]?.id ?? null,
  );
  const [typed, setTyped] = useState("");

  const { name, email, isTeam, listings, liveListings, blogPosts, recipients } = preview;
  const needsRecipient = listings > 0;
  const recipientName = recipients.find((r) => r.id === recipient)?.name ?? "the team member you choose";

  function close() {
    setOpen(false);
    setError(null);
    setTyped("");
  }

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
      const response = await fetch(`/api/studio/users/${id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transferTo: needsRecipient ? recipient : null, confirmEmail: isTeam ? typed.trim() : "" }),
      });
      const body = (await response.json().catch(() => null)) as
        | { error?: string; listingsMoved?: number; movedTo?: string | null }
        | null;
      if (!response.ok) throw new Error(body?.error || "Could not delete this account.");
      close();
      const moved = body?.listingsMoved ?? 0;
      feedback.toast(
        moved > 0
          ? `Account deleted. ${plural(moved, "listing")} moved to ${body?.movedTo ?? recipientName}.`
          : "Account deleted.",
      );
      router.push("/studio/users");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete this account.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <StudioButton variant="danger-outline" size="md" onClick={() => setOpen(true)}>
        Delete account
      </StudioButton>
      <ConfirmDialog
        open={open}
        onClose={close}
        onConfirm={() => void remove()}
        title={isTeam ? `Delete this ${ROLE_LABEL[preview.role] ?? "team"} account?` : "Delete this account?"}
        confirmLabel="Delete account"
        tone="danger"
        busy={busy}
        error={error}
      >
        <div className="space-y-4">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <strong className="text-ink">{name}</strong>&apos;s account is erased now, with their saved homes,
              searches, alerts and notes.{isTeam ? " They lose access to Studio straight away." : ""}
            </li>
            {listings > 0 ? (
              <li>
                Their {plural(listings, "listing")}
                {liveListings > 0 ? ` (${liveListings} live)` : ""} move to{" "}
                <strong className="text-ink">{recipientName}</strong> and stay on the site.
              </li>
            ) : null}
            {blogPosts > 0 ? (
              <li>Their {plural(blogPosts, "blog post")} stay published, without an author.</li>
            ) : null}
            <li>Inquiries they sent stay in your records. This can&apos;t be undone.</li>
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
              <p className="text-caption text-negative">
                There&apos;s no other active team member to receive their listings.
              </p>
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
    </>
  );
}
