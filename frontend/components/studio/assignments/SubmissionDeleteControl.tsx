"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { StudioButton } from "@/components/studio/StudioButton";
import { Card, CardHeader } from "@/components/studio/ui/Card";
import { ConfirmDialog } from "@/components/ui/Dialogs";
import type { ReviewSubmission } from "@/lib/api/studioAdmin";
import { useDeleteSubmission } from "@/lib/queries/studioAdmin";

/** Permanently remove an assignment / listing submission from the Studio. */
export function SubmissionDeleteControl({ submission }: { submission: ReviewSubmission }) {
  const router = useRouter();
  const feedback = useStudioFeedback();
  const remove = useDeleteSubmission();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const live = submission.status === "approved";
  const label = submission.purpose === "assignment" ? "assignment" : "listing";

  async function confirmRemove() {
    setError(null);
    try {
      await remove.mutateAsync(submission.id);
      setOpen(false);
      feedback.toast(`${label[0].toUpperCase()}${label.slice(1)} deleted.`);
      router.push("/studio/assignments");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : `Could not delete this ${label}.`);
    }
  }

  return (
    <>
      <Card className="space-y-3">
        <CardHeader
          headingLevel={3}
          title={`Delete this ${label}`}
          description={
            live
              ? "Permanent. It is live now, so its public page will stop working."
              : "Permanent. Photos and documents uploaded with it are removed too."
          }
        />
        <StudioButton variant="danger-outline" size="md" block onClick={() => setOpen(true)}>
          Delete {label}
        </StudioButton>
      </Card>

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
          <strong className="text-ink">{submission.title || `Submission #${submission.id}`}</strong> and its
          photos and documents will be permanently deleted.
          {live ? " It is live now, so buyers will no longer be able to open its page." : null}
        </p>
      </ConfirmDialog>
    </>
  );
}
