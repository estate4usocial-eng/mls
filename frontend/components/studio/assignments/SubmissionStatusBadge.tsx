import { StatusBadge, type StudioTone } from "@/components/studio/ui/Badge";

/** Review-queue status → kit tone. Unknown statuses fall back to neutral. */
export const SUBMISSION_TONE: Record<string, StudioTone> = {
  submitted: "warning",
  under_review: "info",
  needs_changes: "accent",
  approved: "success",
  rejected: "danger",
  withdrawn: "neutral",
  archived: "neutral",
};

export function SubmissionStatusBadge({
  status,
  label,
  className,
}: {
  status: string;
  label: string;
  className?: string;
}) {
  return (
    <StatusBadge tone={SUBMISSION_TONE[status] ?? "neutral"} className={className}>
      {label}
    </StatusBadge>
  );
}
