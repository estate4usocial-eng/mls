"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArchiveX, Clock, Copy } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button, LinkButton } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/States";
import {
  canCopyToDraft,
  canWithdraw,
  hasPendingWithdrawal,
  isEditable,
  type ListingSubmission,
  type SubmissionStatus,
} from "@/lib/api/listingSubmissions";
import { formatDate, formatLeasePrice, formatPrice, toNumber } from "@/lib/utils/format";
import { submissionsApi } from "@/components/sell/submissionClient";
import { useUserKeys } from "@/components/providers/AuthProvider";
import { toast } from "@/lib/ui/toast";
import { useMySubmissions } from "@/lib/queries/submissions";

const STATUS_TONES: Record<SubmissionStatus, BadgeTone> = {
  draft: "neutral",
  submitted: "navy",
  under_review: "navy",
  needs_changes: "warm",
  approved: "positive",
  rejected: "negative",
  withdrawn: "neutral",
  archived: "neutral",
};

/**
 * "My listings" tab: the signed-in user's own submissions with their review
 * status. Self-contained (fetches its own data, no props) so the /watched page
 * can mount it as a tab without wiring.
 */
export function MyListingsPanel() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const query = useMySubmissions();
  const keys = useUserKeys();
  const [confirming, setConfirming] = useState<ListingSubmission | null>(null);
  const [reason, setReason] = useState("");
  // A draft is withdrawn at once; anything submitted is taken off the site at once
  // and our team confirms the withdrawal (or restores it).
  const isDraft = confirming?.status === "draft";

  // Patch the row in place, then revalidate in the background.
  function applyUpdate(updated: ListingSubmission) {
    if (!keys) return;
    queryClient.setQueryData<ListingSubmission[]>(keys.submissions, (current) =>
      current?.map((item) => (item.id === updated.id ? updated : item)),
    );
    queryClient.setQueryData(keys.submission(updated.id), updated);
    void queryClient.invalidateQueries({ queryKey: keys.submissions });
  }

  const withdraw = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => submissionsApi.withdraw(id, reason),
    onSuccess: (updated) => {
      applyUpdate(updated);
      setConfirming(null);
    },
  });

  // Take back a pending request before our team acts on it: the listing goes back as it was.
  const cancelRequest = useMutation({
    mutationFn: (id: number) => submissionsApi.cancelWithdrawal(id),
    onSuccess: (updated) => {
      applyUpdate(updated);
      toast.success("Withdrawal request cancelled. Your listing is back as it was.");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not cancel the request."),
  });

  // Rejected or withdrawn: start again from a copy, then open it in the form.
  const copyToDraft = useMutation({
    mutationFn: (id: number) => submissionsApi.copyToDraft(id),
    onSuccess: (draft) => {
      if (keys) void queryClient.invalidateQueries({ queryKey: keys.submissions });
      if (draft.media_skipped) {
        toast.error(`${draft.media_skipped} file(s) couldn't be copied. Add them again in the form.`);
      } else {
        toast.success("Copied to a new draft.");
      }
      router.push(`/sell/list?id=${draft.id}`);
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not copy this listing."),
  });

  if (query.isPending) {
    return (
      <div className="space-y-3" role="status" aria-label="Loading your listings">
        {Array.from({ length: 3 }).map((_, index) => (
          <Skeleton key={index} className="h-28 w-full rounded-surface" />
        ))}
      </div>
    );
  }

  if (query.isError) {
    return (
      <ErrorState
        title="We couldn't load your listings"
        description={query.error.message}
        onRetry={() => void query.refetch()}
      />
    );
  }

  if (query.data.length === 0) {
    return (
      <EmptyState
        title="No listings yet"
        description="List a pre-construction assignment. Our team reviews every submission before it goes live."
        action={{ label: "List your assignment", href: "/sell/list" }}
      />
    );
  }

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="text-small text-ink-muted">
          {query.data.length} {query.data.length === 1 ? "submission" : "submissions"}
        </p>
        <LinkButton href="/sell/list" variant="secondary" size="sm">
          New assignment
        </LinkButton>
      </div>

      <ul className="space-y-3">
        {query.data.map((submission) => (
          <SubmissionRow
            key={submission.id}
            submission={submission}
            onWithdraw={() => {
              withdraw.reset();
              setReason("");
              setConfirming(submission);
            }}
            onCancelRequest={() => cancelRequest.mutate(submission.id)}
            cancelling={cancelRequest.isPending && cancelRequest.variables === submission.id}
            onCopy={() => copyToDraft.mutate(submission.id)}
            copying={copyToDraft.isPending && copyToDraft.variables === submission.id}
          />
        ))}
      </ul>

      <Modal
        open={confirming !== null}
        onClose={() => setConfirming(null)}
        title={isDraft ? "Withdraw this draft?" : "Withdraw this listing?"}
        description={
          confirming
            ? `${confirming.address_line_1}, ${confirming.city}`
            : undefined
        }
        size="sm"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setConfirming(null)} disabled={withdraw.isPending}>
              Keep it
            </Button>
            <Button
              variant={isDraft ? "danger" : "primary"}
              loading={withdraw.isPending}
              onClick={() => confirming && withdraw.mutate({ id: confirming.id, reason: reason.trim() })}
            >
              {isDraft ? "Withdraw draft" : "Withdraw listing"}
            </Button>
          </div>
        }
      >
        {isDraft ? (
          <p className="text-small text-ink-muted">
            This draft hasn&rsquo;t been submitted, so it is withdrawn straight away.
          </p>
        ) : (
          <div className="space-y-3">
            <p className="text-small text-ink-muted">
              {confirming?.status === "approved"
                ? "We’ll take your listing off the site right away. "
                : "We’ll archive it right away, so it won’t be published. "}
              Nothing is deleted: our team reviews your request and confirms the withdrawal, or contacts you if
              there are any questions. We&rsquo;ll email you a confirmation, and you can cancel the request until
              we&rsquo;ve reviewed it, which puts your listing back as it was.
            </p>
            <div>
              <label htmlFor="withdraw-reason" className="text-caption font-medium text-ink">
                Reason <span className="font-normal text-ink-muted">(optional)</span>
              </label>
              <textarea
                id="withdraw-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={2000}
                rows={3}
                placeholder="For example: sold privately, or no longer assigning"
                className="mt-1 w-full rounded-control border border-line bg-surface px-3 py-2 text-small text-ink placeholder:text-ink-subtle focus:border-navy focus:outline-none"
              />
            </div>
          </div>
        )}
        {withdraw.isError && (
          <p role="alert" className="mt-3 rounded-control bg-negative-soft px-3 py-2 text-small text-negative">
            {withdraw.error.message}
          </p>
        )}
      </Modal>
    </>
  );
}

function SubmissionRow({
  submission,
  onWithdraw,
  onCancelRequest,
  cancelling,
  onCopy,
  copying,
}: {
  submission: ListingSubmission;
  onWithdraw: () => void;
  onCancelRequest: () => void;
  cancelling: boolean;
  onCopy: () => void;
  copying: boolean;
}) {
  const price = toNumber(submission.asking_price);
  const photo = submission.media.find((media) => media.media_type === "photo")?.file_url;
  const editable = isEditable(submission.status);
  const requested = hasPendingWithdrawal(submission);

  return (
    <li className="flex flex-col gap-4 rounded-surface border border-line bg-surface p-4 sm:flex-row sm:items-start">
      <div className="h-20 w-full shrink-0 overflow-hidden rounded-control bg-surface-alt sm:w-28">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- storage URLs vary (Cloudinary / local)
          <img src={photo} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-ink-subtle" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-9.5Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
            </svg>
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={STATUS_TONES[submission.status]}>
            {requested && submission.status === "archived" ? "Off the site" : submission.status_label}
          </Badge>
          <span className="text-caption font-medium text-ink-muted">{submission.purpose_label}</span>
        </div>
        <p className="mt-1.5 truncate text-small font-semibold text-ink">
          {submission.purpose === "assignment" && submission.project_name
            ? `${submission.project_name} · `
            : ""}
          {submission.address_line_1}
          {submission.address_line_2 ? `, ${submission.address_line_2}` : ""}
        </p>
        <p className="text-caption text-ink-muted">
          {submission.city}
          {price !== null
            ? ` · ${submission.purpose === "rent" ? formatLeasePrice(price) : formatPrice(price)}`
            : ""}
          {` · updated ${formatDate(submission.updated_at)}`}
        </p>
        {submission.status === "needs_changes" && submission.review_note && (
          <p className="mt-2 whitespace-pre-line rounded-control bg-gold-soft px-3 py-2 text-caption text-ink">
            <span className="font-semibold">Requested changes: </span>
            {submission.review_note}
          </p>
        )}
        {requested && (
          <div
            role="status"
            className="mt-3 flex items-start gap-2.5 rounded-control border border-navy/15 bg-navy-tint px-3.5 py-2.5"
          >
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-navy" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-small text-ink-soft">
                <span className="font-semibold text-navy">
                  Withdrawal requested
                  {submission.withdrawal_requested_at ? ` ${formatDate(submission.withdrawal_requested_at)}` : ""}.
                </span>{" "}
                {submission.status === "archived"
                  ? "We’ve taken it off the site. Our team will confirm the withdrawal, or contact you if there are any questions."
                  : "Our team will deactivate this listing, or contact you if there are any concerns."}
              </p>
              <button
                type="button"
                onClick={onCancelRequest}
                disabled={cancelling}
                className="mt-1.5 text-caption font-semibold text-navy underline underline-offset-2 hover:text-gold disabled:opacity-50"
              >
                {cancelling ? "Cancelling…" : "Changed your mind? Cancel request"}
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="flex shrink-0 gap-2 sm:flex-col sm:items-stretch">
        {/* Resubmitting is blocked while a withdrawal is pending: cancel it first. */}
        {editable && !requested && (
          <LinkButton href={`/sell/list?id=${submission.id}`} variant="primary" size="sm">
            Continue editing
          </LinkButton>
        )}
        {canCopyToDraft(submission.status) && (
          <Button variant="secondary" size="sm" onClick={onCopy} loading={copying}>
            <Copy className="h-4 w-4" aria-hidden />
            Copy to a new draft
          </Button>
        )}
        {canWithdraw(submission.status) && !requested && (
          <Button
            variant="secondary"
            size="sm"
            onClick={onWithdraw}
            className="border-negative/40 text-negative hover:border-negative hover:bg-negative-soft hover:text-negative"
          >
            <ArchiveX className="h-4 w-4" aria-hidden />
            {submission.status === "draft" ? "Withdraw" : "Withdraw listing"}
          </Button>
        )}
      </div>
    </li>
  );
}
