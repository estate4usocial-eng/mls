"use client";

import { useRef, useState } from "react";
import { useUserKeys } from "@/components/providers/AuthProvider";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/Button";
import type { ListingSubmission } from "@/lib/api/listingSubmissions";
import {
  emptyForm,
  fieldId,
  formFromSubmission,
  payloadAll,
  validateAll,
  type FieldErrors,
  type FieldKey,
  type ListingForm,
  type ListingFormPrefs,
} from "@/components/sell/form";
import { DetailsStep } from "@/components/sell/DetailsStep";
import { PricingStep } from "@/components/sell/PricingStep";
import { PhotosStep } from "@/components/sell/PhotosStep";
import { ListingSuccess } from "@/components/sell/ListingSuccess";
import { ListCard } from "@/components/sell/ListField";
import { useMediaQueue } from "@/components/sell/useMediaQueue";
import {
  SubmissionRequestError,
  submissionsApi,
} from "@/components/sell/submissionClient";
import { toast, toastFormErrors } from "@/lib/ui/toast";

/**
 * Single-page listing form for /sell/list.
 *
 * Saves the full draft, uploads queued media, then submits for review.
 * Mounted with `key` = the submission id so state initialises from props once.
 */
export function ListingWizardForm({
  initial,
  prefs,
}: {
  initial: ListingSubmission | null;
  prefs?: ListingFormPrefs | null;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const keys = useUserKeys();
  const topRef = useRef<HTMLDivElement>(null);
  const queue = useMediaQueue();

  const [submission, setSubmission] = useState<ListingSubmission | null>(initial);
  const [form, setForm] = useState<ListingForm>(() =>
    initial ? formFromSubmission(initial, user) : emptyForm(user, prefs),
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<ListingSubmission | null>(null);

  function set<K extends FieldKey>(key: K, value: ListingForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  }

  function focusFirst(fieldErrors: FieldErrors) {
    const first = Object.keys(fieldErrors).find((key) => fieldErrors[key]);
    if (!first) return;
    requestAnimationFrame(() => document.getElementById(fieldId(first as FieldKey))?.focus());
  }

  function refreshMine() {
    if (keys) void queryClient.invalidateQueries({ queryKey: keys.submissions });
  }

  function applyError(error: unknown) {
    if (!(error instanceof SubmissionRequestError)) {
      toast.error("Something went wrong. Please try again.");
      return;
    }
    const fieldErrors = error.fieldErrors;
    const keys = Object.keys(fieldErrors);
    if (keys.length === 0) {
      toast.error(error.message);
      return;
    }
    setErrors(fieldErrors);
    toastFormErrors(fieldErrors, error.message);
    focusFirst(fieldErrors);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const fieldErrors = validateAll(form);
    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors);
      toastFormErrors(fieldErrors);
      focusFirst(fieldErrors);
      return;
    }

    setBusy(true);
    try {
      const payload = payloadAll(form);
      const saved = submission
        ? await submissionsApi.update(submission.id, payload)
        : await submissionsApi.create(payload);
      setSubmission(saved);
      refreshMine();

      const uploaded = await queue.uploadAll(saved.id, saved.media.length);
      if (!uploaded) {
        toast.error(
          "Some files didn't upload.",
          "Remove them or press Submit again to retry.",
        );
        return;
      }

      const submitted = await submissionsApi.submit(saved.id);
      refreshMine();
      toast.success("Listing submitted for review.");
      setDone(submitted);
      topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (error) {
      applyError(error);
    } finally {
      setBusy(false);
    }
  }

  if (done) return <ListingSuccess submission={done} />;

  return (
    <div ref={topRef} className="w-full scroll-mt-28 space-y-4">
      {submission?.status === "needs_changes" && submission.review_note && (
        <div className="rounded-surface border border-gold bg-gold-soft px-4 py-3 text-small text-ink">
          <p className="font-semibold">Changes requested by our review team</p>
          <p className="mt-1 whitespace-pre-line text-ink-soft">{submission.review_note}</p>
        </div>
      )}

      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        <DetailsStep form={form} errors={errors} set={set} />
        <PricingStep form={form} errors={errors} set={set} />

        <ListCard
          title="Photos & declarations"
          description="Add photos or floor plans, then confirm the statements below."
          footer={
            <div className="flex flex-wrap items-center justify-end gap-2 rounded-b-surface border-t border-line bg-surface-alt px-4 py-3 sm:px-5">
              <Button type="submit" variant="primary" size="sm" className="min-w-40" loading={busy}>
                Submit for review
              </Button>
            </div>
          }
        >
          <PhotosStep
            form={form}
            errors={errors}
            set={set}
            queue={queue}
            existing={submission?.media ?? []}
            uploading={busy}
          />
        </ListCard>
      </form>
    </div>
  );
}
