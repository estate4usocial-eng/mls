"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useCan } from "@/components/studio/StudioAccessProvider";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { StudioLinkButton } from "@/components/studio/StudioButton";
import { StudioRowMenu } from "@/components/studio/StudioRowMenu";
import { ConfirmDialog } from "@/components/ui/Dialogs";
import type { ReviewSubmissionSummary } from "@/lib/api/studioAdmin";
import { useDeleteSubmission } from "@/lib/queries/studioAdmin";

/** Review + delete actions for one row in the Studio assignments queue. Delete needs submissions.delete. */
export function AssignmentRowActions({ item }: { item: ReviewSubmissionSummary }) {
  const router = useRouter();
  const feedback = useStudioFeedback();
  const remove = useDeleteSubmission();
  const canDelete = useCan("submissions.delete");
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const label = item.purpose === "assignment" ? "assignment" : "listing";
  const href = `/studio/assignments/${item.id}`;

  async function confirmRemove() {
    setError(null);
    try {
      await remove.mutateAsync(item.id);
      setOpen(false);
      feedback.toast(`${label[0].toUpperCase()}${label.slice(1)} deleted.`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : `Could not delete this ${label}.`);
    }
  }

  return (
    <>
      <div className="flex items-center justify-end gap-1">
        <StudioLinkButton href={href} variant="secondary" size="sm">
          Review
        </StudioLinkButton>
        {/* The menu only adds Delete; without it, Review is already the button. */}
        {canDelete ? (
          <StudioRowMenu
            label={`Actions for ${item.title || `submission ${item.id}`}`}
            actions={[
              { type: "link", label: "Review", href },
              { type: "button", label: "Delete", tone: "danger", onClick: () => setOpen(true) },
            ]}
          />
        ) : null}
      </div>
      {canDelete ? (
        <ConfirmDialog
          open={open}
          onClose={() => {
            setOpen(false);
            setError(null);
          }}
          onConfirm={() => void confirmRemove()}
          title={`Delete this ${label}?`}
          confirmLabel={`Delete ${label}`}
          tone="danger"
          busy={remove.isPending}
          error={error}
        >
          <p>
            <strong className="text-ink">{item.title || `Submission #${item.id}`}</strong> and its photos and
            documents will be permanently deleted.
            {item.status === "approved"
              ? " It is live now, so buyers will no longer be able to open its page."
              : null}
          </p>
        </ConfirmDialog>
      ) : null}
    </>
  );
}
