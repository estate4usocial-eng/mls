"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { StudioButton } from "@/components/studio/StudioButton";
import { ConfirmDialog } from "@/components/ui/Dialogs";

/** Erase a member's account from their Studio profile. */
export function DeleteUserButton({
  id,
  name,
  submissions,
}: {
  id: number;
  name: string;
  /** Listings they submitted; deleted with the account. */
  submissions: number;
}) {
  const router = useRouter();
  const feedback = useStudioFeedback();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/studio/users/${id}`, { method: "DELETE" });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error || "Could not delete this account.");
      }
      setOpen(false);
      feedback.toast("Account deleted.");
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
        onClose={() => {
          setOpen(false);
          setError(null);
        }}
        onConfirm={() => void remove()}
        title="Delete this account?"
        confirmLabel="Delete account"
        tone="danger"
        busy={busy}
        error={error}
      >
        <p>
          <strong className="text-ink">{name}</strong>&apos;s account is erased now, with their saved homes,
          searches, alerts and notes
          {submissions > 0
            ? `, and the ${submissions} listing${submissions === 1 ? "" : "s"} they submitted (live ones leave the site)`
            : ""}
          . Inquiries they sent stay in your records. This can&apos;t be undone.
        </p>
      </ConfirmDialog>
    </>
  );
}
