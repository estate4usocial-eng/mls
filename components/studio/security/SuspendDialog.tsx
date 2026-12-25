"use client";

import { useState } from "react";
import { FormDialog } from "@/components/ui/Dialogs";
import { Field, Textarea } from "@/components/ui/Field";
import { useSuspendAccount } from "@/lib/queries/access";
import { memberName, type AccessMember } from "@/lib/studio/access";
import { isReauthCancelled } from "@/lib/studio/reauth";
import { SUSPENSION_REASON_MAX, suspensionReasonError } from "@/lib/studio/staffRules";
import type { SecurityViewer } from "./shared";

/** Owner-only: suspend an account. A reason is required and goes in the audit log. */
export function SuspendDialog({
  viewer,
  member,
  onClose,
  onSuspended,
}: {
  viewer: SecurityViewer;
  member: AccessMember;
  onClose: () => void;
  onSuspended: () => void;
}) {
  const suspend = useSuspendAccount(viewer.id);
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reasonError = touched ? suspensionReasonError(reason) : null;

  async function submit() {
    setTouched(true);
    if (suspensionReasonError(reason)) return;
    setError(null);
    try {
      await suspend.mutateAsync({ userId: member.id, reason: reason.trim() });
      onSuspended();
    } catch (caught) {
      // Closing the "confirm it's you" dialog is a choice, not a failure.
      if (isReauthCancelled(caught)) return;
      setError(caught instanceof Error ? caught.message : "Could not suspend the account.");
    }
  }

  return (
    <FormDialog
      open
      onClose={onClose}
      title={`Suspend ${memberName(member)}?`}
      description="They'll be signed out of every device straight away and can't sign in until an Owner reinstates them. Their role and permissions are kept for when they come back."
      primaryLabel="Suspend account"
      busy={suspend.isPending}
      primaryDisabled={suspend.isPending || !reason.trim()}
      onPrimary={() => void submit()}
      error={error}
      size="sm"
    >
      <Field
        label="Reason for suspending"
        htmlFor="security-suspend-reason"
        hint={`Recorded in the audit log and shown to other Owners. ${reason.trim().length}/${SUSPENSION_REASON_MAX}`}
        error={reasonError}
        required
      >
        <Textarea
          id="security-suspend-reason"
          value={reason}
          maxLength={SUSPENSION_REASON_MAX}
          onChange={(event) => {
            setReason(event.target.value);
            setError(null);
          }}
          onBlur={() => setTouched(true)}
          placeholder="e.g. Left the company on 20 December"
          aria-invalid={reasonError ? true : undefined}
          size="sm"
          data-autofocus
        />
      </Field>
    </FormDialog>
  );
}
