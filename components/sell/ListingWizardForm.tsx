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
  validatePhotos,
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
import {
  listingSections,
  sectionAnchor,
  sectionComplete,
  sectionNumber,
  type ListingSection,
} from "@/components/sell/sections";
import { cn } from "@/lib/utils/cn";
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
  const [removingId, setRemovingId] = useState<number | null>(null);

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

  // Deletes a file uploaded on an earlier save (and its stored copy).
  async function removeExisting(mediaId: number) {
    if (!submission) return;
    setRemovingId(mediaId);
    try {
      await submissionsApi.deleteMedia(submission.id, mediaId);
      setSubmission((current) =>
        current ? { ...current, media: current.media.filter((media) => media.id !== mediaId) } : current,
      );
      refreshMine();
      toast.success("File removed.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not remove that file.");
    } finally {
      setRemovingId(null);
    }
  }

  // Photos count whether queued here or uploaded on an earlier save.
  const photoCount =
    (submission?.media ?? []).filter((media) => media.media_type === "photo").length +
    queue.items.filter((item) => (item.kind ?? "photo") === "photo").length;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const fieldErrors = { ...validateAll(form), ...validatePhotos(form, photoCount) };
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

  // Live checklist for the progress panel; the same checks run on submit.
  const sections = listingSections(form);
  const pending = { ...validateAll(form), ...validatePhotos(form, photoCount) };
  const completed = sections.filter((section) => sectionComplete(section, pending)).length;

  if (done) return <ListingSuccess submission={done} />;

  return (
    <div ref={topRef} className="grid w-full scroll-mt-28 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="min-w-0 space-y-4">
      <MobileProgress done={completed} total={sections.length} />
      {submission?.status === "needs_changes" && submission.review_note && (
        <div className="rounded-surface border border-gold bg-gold-soft px-4 py-3 text-small text-ink">
          <p className="font-semibold">Changes requested by our review team</p>
          <p className="mt-1 whitespace-pre-line text-ink-soft">{submission.review_note}</p>
        </div>
      )}

      <form id="listing-form" noValidate onSubmit={handleSubmit} className="space-y-4">
        <DetailsStep form={form} errors={errors} set={set} />
        <PricingStep form={form} errors={errors} set={set} />

        <ListCard
          id={sectionAnchor("photos")}
          step={sectionNumber("photos", form)}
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
            onRemoveExisting={(mediaId) => void removeExisting(mediaId)}
            removingId={removingId}
            uploading={busy}
            photoError={photoCount === 0 ? errors.photos : undefined}
          />
        </ListCard>
      </form>
      </div>

      <ProgressPanel sections={sections} pending={pending} done={completed} busy={busy} />
    </div>
  );
}

/** Sticky checklist beside the form (desktop): each section done or to do, and Submit. */
function ProgressPanel({
  sections,
  pending,
  done,
  busy,
}: {
  sections: ListingSection[];
  pending: Record<string, string | undefined>;
  done: number;
  busy: boolean;
}) {
  const percent = Math.round((done / sections.length) * 100);
  return (
    <aside className="hidden lg:sticky lg:top-28 lg:block">
      <div className="rounded-surface border border-line bg-surface p-5 shadow-card">
        <p className="text-caption font-semibold uppercase tracking-[0.12em] text-ink-subtle">Your listing</p>
        <p className="mt-1 text-[15px] font-semibold text-ink">
          {done === sections.length ? "Ready to submit" : `${done} of ${sections.length} sections complete`}
        </p>
        <div
          className="mt-3 h-2 overflow-hidden rounded-full bg-surface-alt"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-label="Listing progress"
        >
          <div className="h-full rounded-full bg-positive transition-[width] duration-300" style={{ width: `${percent}%` }} />
        </div>

        <ol className="mt-4 space-y-1">
          {sections.map((section, index) => {
            const complete = sectionComplete(section, pending);
            return (
              <li key={section.id}>
                <a
                  href={`#${sectionAnchor(section.id)}`}
                  className="flex items-center gap-2.5 rounded-control px-2 py-1.5 text-small text-ink-soft transition-colors hover:bg-surface-alt hover:text-ink"
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-bold",
                      complete ? "bg-positive text-white" : "border border-line bg-surface text-ink-muted",
                    )}
                  >
                    {complete ? (
                      <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
                        <path d="M2.5 6.2 4.9 8.5 9.5 3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    ) : (
                      index + 1
                    )}
                  </span>
                  <span className={cn("min-w-0 flex-1 truncate", complete && "text-ink")}>{section.title}</span>
                  <span className="sr-only">{complete ? "complete" : "to do"}</span>
                </a>
              </li>
            );
          })}
        </ol>

        <Button type="submit" form="listing-form" variant="primary" className="mt-4 w-full" loading={busy}>
          Submit for review
        </Button>
        <p className="mt-2 text-center text-caption text-ink-muted">Your draft is saved when you submit.</p>
      </div>

      <div className="mt-4 rounded-surface border border-line bg-surface-alt p-5">
        <p className="text-small font-semibold text-ink">What happens next</p>
        <ol className="mt-3 space-y-3 text-caption text-ink-soft">
          {[
            ["Our team reviews", "We check the details and may ask for changes."],
            ["Your listing goes live", "Approved assignments appear on HomeAtlas."],
            ["Buyers reach out", "Enquiries come to you through our team."],
          ].map(([title, text], index) => (
            <li key={title} className="flex gap-2.5">
              <span className="grid size-5 shrink-0 place-items-center rounded-full bg-gold text-[11px] font-bold text-navy">
                {index + 1}
              </span>
              <span>
                <span className="block font-semibold text-ink">{title}</span>
                {text}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </aside>
  );
}

/** Small screens: a one-line progress bar above the form instead of the panel. */
function MobileProgress({ done, total }: { done: number; total: number }) {
  const percent = Math.round((done / total) * 100);
  return (
    <div className="flex items-center gap-3 rounded-control border border-line bg-surface px-4 py-3 lg:hidden">
      <span className="shrink-0 text-caption font-semibold text-ink">
        {done} of {total} done
      </span>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-alt" aria-hidden="true">
        <div className="h-full rounded-full bg-positive transition-[width] duration-300" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
