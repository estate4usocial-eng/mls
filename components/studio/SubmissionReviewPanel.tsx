"use client";

import { useEffect, useId, useState } from "react";
import { useStudioAccess } from "@/components/studio/StudioAccessProvider";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { StudioButton, type StudioButtonVariant } from "@/components/studio/StudioButton";
import { SubmissionDeleteControl } from "@/components/studio/assignments/SubmissionDeleteControl";
import { SubmissionStatusBadge } from "@/components/studio/assignments/SubmissionStatusBadge";
import { Banner } from "@/components/studio/ui/Banner";
import { StatusBadge } from "@/components/studio/ui/Badge";
import { Card, CardHeader } from "@/components/studio/ui/Card";
import { CheckCard } from "@/components/studio/ui/FieldGrid";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { Switch } from "@/components/ui/Switch";
import { formatDate, formatRelativeTime } from "@/lib/utils/format";
import {
  DECISION_LABELS,
  hasPendingWithdrawal,
  NOTE_REQUIRED,
  restoreStatusLabel,
  type ReviewDecision,
  type ReviewSubmission,
  type StudioPreconSummary,
} from "@/lib/api/studioAdmin";
import {
  searchStudioPrecon,
  useDecideSubmission,
  useDismissWithdrawal,
  useFeatureSubmission,
  useLinkSubmissionPrecon,
} from "@/lib/queries/studioAdmin";
import { submissionReviewControls, withdrawalRequestControls } from "@/lib/studio/actionGates";

const DECISION_VARIANT: Record<ReviewDecision, StudioButtonVariant> = {
  submitted: "secondary",
  approved: "primary",
  under_review: "ghost",
  needs_changes: "secondary",
  rejected: "danger-outline",
  withdrawn: "danger",
  archived: "secondary",
};
// Most useful first. `withdrawn` has its own card (WithdrawalRequest), not a button here.
const ORDER: ReviewDecision[] = ["approved", "needs_changes", "under_review", "submitted", "rejected", "archived"];

/** Decision buttons, the note to the submitter, and the pre-con project link. */
export function SubmissionReviewPanel({ submission }: { submission: ReviewSubmission }) {
  const id = useId();
  const feedback = useStudioFeedback();
  const access = useStudioAccess();
  const decide = useDecideSubmission(submission.id);
  const [note, setNote] = useState(submission.reviewNote);
  const [notify, setNotify] = useState(true);
  const [result, setResult] = useState<string | null>(null);
  const [noteError, setNoteError] = useState<string | null>(null);

  async function apply(decision: ReviewDecision) {
    setResult(null);
    setNoteError(null);
    // Restoring a withdrawal-archived listing puts its old note back: none needed.
    if (NOTE_REQUIRED.has(decision) && !note.trim() && !submission.archivedForWithdrawal) {
      setNoteError("Tell the submitter what to change or why it was declined.");
      return;
    }

    if (decision === "withdrawn") {
      const accepted = await feedback.confirm({
        title: "Confirm this withdrawal?",
        // The owner asked for this, so they are always told it is done.
        message: `“${submission.title || "This listing"}” will be marked withdrawn${submission.status === "archived" ? " (it is already off the public site)" : " and leave the public site"}. ${notify || hasPendingWithdrawal(submission) ? "The owner will be emailed." : "The owner will not be emailed."}`,
        destructive: true,
        confirmLabel: "Confirm withdrawal",
      });
      if (!accepted) return;
    }

    if (decision === "archived") {
      const accepted = await feedback.confirm({
        title: "Archive this listing?",
        message: `“${submission.title || "This listing"}” will leave the public site and move to Archived. Nothing is deleted and you can restore it later. ${hasPendingWithdrawal(submission) ? "The owner asked to withdraw it, so this settles their request and they will be emailed." : "The owner is not emailed."}`,
        confirmLabel: "Archive",
      });
      if (!accepted) return;
    }

    if (decision === "rejected") {
      const unpublishing = submission.status === "approved";
      const accepted = await feedback.confirm({
        title: unpublishing ? "Unpublish this submission?" : "Reject this submission?",
        message: unpublishing
          ? `“${submission.title || "This listing"}” will leave the public site. ${notify ? "The submitter will be emailed." : "The submitter will not be emailed."}`
          : `Reject “${submission.title || "this submission"}”? ${notify ? "The submitter will be emailed." : "The submitter will not be emailed."}`,
        destructive: true,
        confirmLabel: unpublishing ? "Unpublish" : "Reject",
      });
      if (!accepted) return;
    }

    try {
      // Archiving is internal housekeeping: the owner is never emailed about it.
      const emailOwner = decision === "archived" ? false : notify;
      const updated = await decide.mutateAsync({ status: decision, review_note: note.trim(), notify: emailOwner });
      const message =
        `Marked ${updated.statusLabel.toLowerCase()}.` +
        (emailOwner ? (updated.emailed ? ` ${submission.contactEmail} was emailed.` : " The email could not be sent.") : "");
      setResult(message);
      feedback.toast(message);
    } catch (error) {
      feedback.toast(error instanceof Error ? error.message : "Could not update decision.", { error: true });
    }
  }

  // A withdrawal-archived listing is confirmed or restored from its own card.
  const withdrawalCard = hasPendingWithdrawal(submission) && submission.allowedDecisions.includes("withdrawn");
  const available = submission.archivedForWithdrawal && withdrawalCard
    ? []
    : ORDER.filter((d) => submission.allowedDecisions.includes(d));
  // Hidden, not disabled: only the moves this viewer's role may make (the server checks the same codes).
  const controls = submissionReviewControls(access, submission.status, available);
  const decisions = available.filter((d) => controls.decisions.includes(d));
  const withdrawal = withdrawalRequestControls(access, submission);

  return (
    <div className="space-y-4">
      {withdrawalCard && (
        <WithdrawalRequest
          submission={submission}
          onDeactivate={() => void apply("withdrawn")}
          deactivating={decide.isPending && decide.variables?.status === "withdrawn"}
          busy={decide.isPending}
          canConfirm={withdrawal.confirm}
          canRestore={withdrawal.restore}
        />
      )}
      <Card className="space-y-4">
        <CardHeader
          title="Decision"
          description="The submitter is emailed your note unless you turn email off."
          actions={<SubmissionStatusBadge status={submission.status} label={submission.statusLabel} />}
        />
        {decisions.length === 0 ? (
          <p className="rounded-[10px] border border-studio-line bg-studio-soft px-3 py-2.5 text-small text-studio-muted">
            {submission.archivedForWithdrawal && withdrawalCard
              ? withdrawal.confirm || withdrawal.restore
                ? "Confirm the withdrawal or restore the listing above. The note and email setting below still apply."
                : "Your role can't settle this withdrawal request."
              : available.length > 0
                ? "Your role can't make review decisions on this submission."
                : `No review actions are available for a ${submission.statusLabel.toLowerCase()} submission.`}
          </p>
        ) : (
          <>
            <Field
              label="Note to the submitter"
              htmlFor={`${id}-note`}
              hint="Required when requesting changes or rejecting. Included in the email."
              error={noteError}
            >
              <Textarea id={`${id}-note`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={4000} className="min-h-24" />
            </Field>
            <CheckCard
              label={
                <>
                  Email the submitter
                  {submission.contactEmail ? (
                    <span className="block truncate text-caption font-normal text-studio-muted">{submission.contactEmail}</span>
                  ) : null}
                </>
              }
              checked={notify}
              onChange={setNotify}
            />
            <div className="flex flex-col gap-2 border-t border-studio-line-soft pt-4">
              {decisions.map((decision) => (
                <StudioButton
                  key={decision}
                  variant={DECISION_VARIANT[decision]}
                  size="md"
                  block
                  onClick={() => void apply(decision)}
                  loading={decide.isPending && decide.variables?.status === decision}
                  disabled={decide.isPending}
                >
                  {submission.status === "approved" && decision === "rejected"
                    ? "Unpublish (reject)"
                    : submission.status === "archived" && decision === "approved"
                      ? "Restore and publish"
                      : submission.status === "archived" && decision === "under_review"
                        ? "Restore to review"
                        : submission.status === "archived" && decision === "needs_changes"
                          ? "Restore to needs changes"
                          : DECISION_LABELS[decision]}
                </StudioButton>
              ))}
            </div>
          </>
        )}
        <div aria-live="polite" className="empty:hidden">
          {decide.error && (
            <p role="alert" className="text-caption text-studio-danger">
              {decide.error.message}
            </p>
          )}
          {result && <Banner tone="success">{result}</Banner>}
        </div>
      </Card>

      {submission.purpose === "assignment" && (controls.linkProject || submission.preconId) ? (
        <PreconLink submission={submission} canEdit={controls.linkProject} />
      ) : null}
      {submission.purpose === "assignment" && controls.feature && <HomepagePin submission={submission} />}
      {controls.delete && <SubmissionDeleteControl submission={submission} />}
    </div>
  );
}

/**
 * The owner asked to take the listing down. New requests archive it at once
 * (off the public site); staff then confirm the withdrawal (status → withdrawn,
 * owner emailed) or restore it to the status it had after talking to them.
 * Older requests left the listing up: staff deactivate it or dismiss the request.
 */
function WithdrawalRequest({
  submission,
  onDeactivate,
  deactivating,
  busy,
  canConfirm,
  canRestore,
}: {
  submission: ReviewSubmission;
  onDeactivate: () => void;
  deactivating: boolean;
  busy: boolean;
  canConfirm: boolean;
  canRestore: boolean;
}) {
  const feedback = useStudioFeedback();
  const dismiss = useDismissWithdrawal(submission.id);
  const requestedAt = submission.withdrawalRequestedAt;
  const archived = submission.archivedForWithdrawal;
  const restoreTo = restoreStatusLabel(submission);

  async function onDismiss() {
    const accepted = await feedback.confirm(
      archived
        ? {
            title: "Restore this listing?",
            message: `It goes back to ${restoreTo}${submission.statusBeforeArchive === "approved" ? " and is shown on the public site again, with its original listed date" : ""}. The request leaves the queue and the owner is emailed that their listing was restored, so contact them first.`,
            confirmLabel: "Restore listing",
          }
        : {
            title: "Dismiss this withdrawal request?",
            message: "The listing stays as it is and the request leaves the queue. The owner will be emailed that their listing is staying up, so contact them first.",
            confirmLabel: "Dismiss request",
          },
    );
    if (!accepted) return;
    dismiss.mutate(undefined, {
      onSuccess: () => feedback.toast(archived ? "Listing restored." : "Withdrawal request dismissed."),
      onError: (error) =>
        feedback.toast(error instanceof Error ? error.message : "Could not dismiss the request.", { error: true }),
    });
  }

  return (
    <Card className="space-y-3 border-studio-warning/40">
      <CardHeader
        headingLevel={3}
        title="Withdrawal requested"
        description={
          archived
            ? `The owner asked us to take this listing down, so it was archived at once and is off the public site. Confirm the withdrawal, or restore it to ${restoreTo}.`
            : "The owner asked us to take this listing down. It is still up: deactivate it, or contact them and dismiss the request."
        }
        actions={<StatusBadge tone="warning">{archived ? "Archived" : "Pending"}</StatusBadge>}
      />
      {requestedAt && (
        <p className="text-small text-studio-muted" title={formatDate(requestedAt)}>
          Requested {formatRelativeTime(requestedAt)}
          {submission.contactEmail ? ` by ${submission.contactEmail}` : ""}
        </p>
      )}
      <div className="rounded-[10px] border border-studio-line bg-studio-soft px-3 py-2.5 text-small">
        <p className="text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-studio-muted">Reason</p>
        <p className="mt-1 whitespace-pre-line text-studio-ink">
          {submission.withdrawalReason || <span className="text-studio-subtle">No reason given</span>}
        </p>
      </div>
      {canConfirm || canRestore ? (
        <>
          <div className="flex flex-col gap-2 border-t border-studio-line-soft pt-3">
            {canConfirm ? (
              <StudioButton variant="danger" size="md" block onClick={onDeactivate} loading={deactivating} disabled={busy || dismiss.isPending}>
                {DECISION_LABELS.withdrawn}
              </StudioButton>
            ) : null}
            {canRestore ? (
              <StudioButton variant="ghost" size="md" block onClick={() => void onDismiss()} loading={dismiss.isPending} disabled={busy}>
                {archived ? `Restore to ${restoreTo}` : "Dismiss request"}
              </StudioButton>
            ) : null}
          </div>
          {canConfirm ? (
            <p className="text-caption text-studio-muted">
              Confirming uses the note in Decision below. The owner is always emailed.
            </p>
          ) : null}
        </>
      ) : null}
    </Card>
  );
}

/** Pin to the homepage "New assignments" rail; pinned rows lead by position. */
function HomepagePin({ submission }: { submission: ReviewSubmission }) {
  const id = useId();
  const feedback = useStudioFeedback();
  const feature = useFeatureSubmission(submission.id);
  const [order, setOrder] = useState(
    submission.featuredOrder === null ? "" : String(submission.featuredOrder),
  );
  const [orderError, setOrderError] = useState<string | null>(null);
  const live = submission.status === "approved";

  function save(isFeatured: boolean) {
    setOrderError(null);
    const raw = order.trim();
    const position = raw ? Number(raw) : null;
    if (isFeatured && position !== null && (!Number.isInteger(position) || position < 1 || position > 999)) {
      setOrderError("Use a whole number from 1 to 999, or leave blank.");
      return;
    }
    feature.mutate(
      { isFeatured, featuredOrder: isFeatured ? position : null },
      {
        onSuccess: () =>
          feedback.toast(isFeatured ? "Pinned to the homepage." : "Removed from the homepage pins."),
        onError: (error) =>
          feedback.toast(error instanceof Error ? error.message : "Could not update the pin.", { error: true }),
      },
    );
  }

  return (
    <Card className="space-y-4">
      <CardHeader
        headingLevel={3}
        title="Homepage"
        description={
          <>
            Pinned assignments lead the &ldquo;New Assignments&rdquo; rail. The newest approved ones fill the rest.
            {!live && " It only shows once approved."}
          </>
        }
      />
      <div className="flex items-center justify-between gap-3 rounded-[10px] border border-studio-line bg-studio-soft px-3 py-2.5">
        <span id={`${id}-pin`} className="text-small font-medium text-studio-ink">
          Feature on the homepage
        </span>
        <Switch
          aria-labelledby={`${id}-pin`}
          checked={submission.isFeatured}
          disabled={feature.isPending}
          onCheckedChange={(checked) => save(checked)}
        />
      </div>
      {submission.isFeatured && (
        <div className="flex items-end gap-2 [&>*:first-child]:min-w-0 [&>*:first-child]:flex-1">
          <Field
            label="Position"
            htmlFor={`${id}-order`}
            hint="1 shows first. Leave blank to sort by newest."
            error={orderError ?? undefined}
          >
            <Input
              id={`${id}-order`}
              inputMode="numeric"
              value={order}
              onChange={(event) => setOrder(event.target.value)}
            />
          </Field>
          <StudioButton size="sm" variant="secondary" onClick={() => save(true)} loading={feature.isPending}>
            Save
          </StudioButton>
        </div>
      )}
    </Card>
  );
}

function PreconLink({ submission, canEdit }: { submission: ReviewSubmission; canEdit: boolean }) {
  const id = useId();
  const feedback = useStudioFeedback();
  const link = useLinkSubmissionPrecon(submission.id);
  const [query, setQuery] = useState(submission.projectName);
  const [options, setOptions] = useState<StudioPreconSummary[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Debounced project search; the latest keystroke wins.
  useEffect(() => {
    const term = query.trim();
    // Short queries show nothing (see `visible`), so there is nothing to fetch.
    if (!canEdit || term.length < 2) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      setSearchError(null);
      try {
        const items = await searchStudioPrecon(term);
        if (!cancelled) setOptions(items);
      } catch (error) {
        if (!cancelled) setSearchError(error instanceof Error ? error.message : "Search failed.");
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, canEdit]);

  const visible = query.trim().length >= 2 ? options : [];

  async function unlink() {
    const label = submission.preconTitle ?? `Project #${submission.preconId}`;
    const accepted = await feedback.confirm({
      title: "Unlink this project?",
      message: `Remove the link to “${label}”? This assignment will no longer appear on that project page.`,
      destructive: true,
      confirmLabel: "Unlink",
    });
    if (!accepted) return;
    link.mutate(null, {
      onSuccess: () => feedback.toast("Project unlinked."),
      onError: (error) =>
        feedback.toast(error instanceof Error ? error.message : "Could not unlink.", { error: true }),
    });
  }

  return (
    <Card className="space-y-4">
      <CardHeader
        headingLevel={3}
        title="Pre-con project"
        description="Linking shows this assignment on the project's page and uses the project for similar listings."
        actions={
          submission.preconId ? (
            <StatusBadge tone="success">Linked</StatusBadge>
          ) : (
            <StatusBadge tone="warning">Not linked</StatusBadge>
          )
        }
      />
      {submission.preconId ? (
        <div className="flex items-center justify-between gap-3 rounded-[10px] border border-studio-line bg-studio-soft px-3 py-2">
          <span className="min-w-0 truncate text-small font-medium text-studio-ink">{submission.preconTitle ?? `Project #${submission.preconId}`}</span>
          {canEdit ? (
            <StudioButton size="sm" variant="ghost" onClick={() => void unlink()} loading={link.isPending}>
              Unlink
            </StudioButton>
          ) : null}
        </div>
      ) : null}
      {canEdit ? (
        <>
          <Field label="Find a project" htmlFor={`${id}-search`} hint={`Submitted as “${submission.projectName || "—"}” by ${submission.builderName || "unknown builder"}.`}>
            <Input id={`${id}-search`} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Project name or ID" />
          </Field>
          {searching && <p className="text-caption text-studio-muted">Searching…</p>}
          {searchError && <p className="text-caption text-studio-danger">{searchError}</p>}
          {visible.length > 0 && (
            <ul className="max-h-60 divide-y divide-studio-line-soft overflow-y-auto rounded-[10px] border border-studio-line">
              {visible.map((option) => (
                <li
                  key={option.id}
                  className={
                    option.id === submission.preconId
                      ? "flex items-center justify-between gap-3 bg-studio-accent-soft px-3 py-2"
                      : "flex items-center justify-between gap-3 px-3 py-2 hover:bg-studio-hover"
                  }
                >
                  <div className="min-w-0">
                    <p className="truncate text-small font-medium text-studio-ink">{option.title}</p>
                    <p className="truncate text-caption text-studio-muted">
                      #{option.id}
                      {option.developer ? ` · ${option.developer}` : ""}
                      {option.status !== "publish" ? ` · ${option.status}` : ""}
                    </p>
                  </div>
                  <StudioButton
                    size="xs"
                    variant="secondary"
                    onClick={() => link.mutate(option.id)}
                    disabled={link.isPending || option.id === submission.preconId}
                  >
                    {option.id === submission.preconId ? "Linked" : "Link"}
                  </StudioButton>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : null}
      {link.error && (
        <p role="alert" className="text-caption text-studio-danger">
          {link.error.message}
        </p>
      )}
    </Card>
  );
}
