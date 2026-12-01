"use client";

import { useState } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button, LinkButton } from "@/components/ui/Button";
import { ErrorState, Skeleton } from "@/components/ui/States";
import { CallMeLeadForm } from "@/components/sell/CallMeLeadForm";
import { ListingWizardForm } from "@/components/sell/ListingWizardForm";
import type { ListingFormPrefs } from "@/components/sell/form";
import { usePhoneGate } from "@/lib/hooks/usePhoneGate";
import {
  isEditable,
  type ListingSubmission,
  type SubmissionPurpose,
} from "@/lib/api/listingSubmissions";
import { formatDate } from "@/lib/utils/format";
import { useMySubmissions, useSubmission } from "@/lib/queries/submissions";

const PURPOSE_TILES: Array<{
  value: SubmissionPurpose;
  title: string;
  body: string;
}> = [
  { value: "sale", title: "For sale", body: "List a home you want to sell." },
  { value: "rent", title: "For rent", body: "List a home or unit to lease." },
  {
    value: "assignment",
    title: "Assignment",
    body: "List a pre-construction contract before closing.",
  },
];

/**
 * List-your-property entry point.
 *
 * 1. Gate: the backend refuses to submit without a verified phone, so the
 *    wizard only opens behind usePhoneGate. A verified user skips the intro.
 * 2. Resolve what to edit: `?id=` (from My listings → Continue editing), else
 *    offer to resume the newest draft rather than silently starting a second.
 * 3. Hand off to ListingWizardForm, keyed by submission id so it initialises
 *    its state from the chosen record exactly once.
 *
 * `prefs` come from `?purpose=` / address query params for a smooth handoff.
 */
export function ListingWizard({
  submissionId,
  prefs,
}: {
  submissionId: number | null;
  prefs?: ListingFormPrefs | null;
}) {
  const { user } = useAuth();
  const { gate, verified } = usePhoneGate();
  const [started, setStarted] = useState(false);
  const [showCallMe, setShowCallMe] = useState(false);
  const [localPurpose, setLocalPurpose] = useState<SubmissionPurpose | null>(
    prefs?.purpose ?? null,
  );
  const active = Boolean(user) && (started || verified);

  const effectivePrefs: ListingFormPrefs = {
    ...prefs,
    purpose: localPurpose ?? prefs?.purpose ?? null,
  };

  if (!active) {
    if (showCallMe) {
      const assignment = effectivePrefs.purpose === "assignment";
      return (
        <CallMeLeadForm
          intent={assignment ? "sell_assignment" : "sell_valuation"}
          sourcePage="/sell/list"
          headline="Prefer we call you?"
          blurb="Share a few details and a HomeAtlas advisor will follow up — no long form required."
          submitLabel="Request a call"
          messageLines={[
            assignment
              ? "[List page — assignment callback request]"
              : "[List page — listing callback request]",
            effectivePrefs.purpose ? `Purpose: ${effectivePrefs.purpose}` : null,
            effectivePrefs.address_line_1
              ? `Address: ${effectivePrefs.address_line_1}`
              : null,
          ].filter(Boolean) as string[]}
          metadata={{
            purpose: effectivePrefs.purpose ?? null,
            property_context: {
              address: effectivePrefs.address_line_1 || null,
              city: effectivePrefs.city || null,
              postal_code: effectivePrefs.postal_code || null,
            },
          }}
          onCancel={() => setShowCallMe(false)}
        />
      );
    }

    return (
      <IntroCard
        signedIn={Boolean(user)}
        purpose={localPurpose}
        onSelectPurpose={setLocalPurpose}
        onStart={() => gate(() => setStarted(true))}
        onCallMe={() => setShowCallMe(true)}
      />
    );
  }

  return submissionId ? (
    <ResumeById id={submissionId} prefs={effectivePrefs} />
  ) : (
    <ResumeLatest prefs={effectivePrefs} />
  );
}

function IntroCard({
  signedIn,
  purpose,
  onSelectPurpose,
  onStart,
  onCallMe,
}: {
  signedIn: boolean;
  purpose: SubmissionPurpose | null;
  onSelectPurpose: (value: SubmissionPurpose) => void;
  onStart: () => void;
  onCallMe: () => void;
}) {
  return (
    <div className="rounded-surface border border-line bg-surface p-6 shadow-card md:p-8">
      <h2 className="text-center text-h2 text-ink">List your property or assignment</h2>
      <p className="mx-auto mt-2 max-w-md text-center text-small text-ink-muted">
        About five minutes. Our team reviews every submission before it goes live.
        {signedIn
          ? " We’ll confirm your phone number first so buyers’ inquiries reach a real person."
          : " Sign in and confirm your phone number to get started."}
      </p>

      <fieldset className="mt-8">
        <legend className="mb-3 text-small font-medium text-ink">What are you listing?</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {PURPOSE_TILES.map((tile) => {
            const selected = purpose === tile.value;
            return (
              <button
                key={tile.value}
                type="button"
                onClick={() => onSelectPurpose(tile.value)}
                className={
                  selected
                    ? "rounded-control border border-navy bg-navy/5 px-4 py-3 text-left"
                    : "rounded-control border border-line bg-surface px-4 py-3 text-left hover:border-navy/30"
                }
                aria-pressed={selected}
              >
                <span className="block text-small font-semibold text-ink">{tile.title}</span>
                <span className="mt-1 block text-caption text-ink-muted">{tile.body}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <Button
        variant="primary"
        size="lg"
        className="mt-6 w-full"
        onClick={onStart}
        disabled={!purpose}
      >
        Get started
      </Button>
      <p className="mt-4 text-center text-caption text-ink-muted">
        Prefer not to fill the form?{" "}
        <button
          type="button"
          onClick={onCallMe}
          className="font-medium text-navy underline-offset-2 hover:underline"
        >
          Prefer we call you?
        </button>
      </p>
    </div>
  );
}

function LoadingCard() {
  return (
    <div className="space-y-4 rounded-surface border border-line bg-surface p-6" role="status" aria-label="Loading">
      <Skeleton className="h-7 w-full" />
      <Skeleton className="h-6 w-1/2" />
      <Skeleton className="h-11 w-full" />
      <Skeleton className="h-11 w-full" />
    </div>
  );
}

function ResumeById({ id, prefs }: { id: number; prefs: ListingFormPrefs }) {
  const query = useSubmission(id);

  if (query.isPending) return <LoadingCard />;
  if (query.isError) {
    return (
      <ErrorState
        title="We couldn't open that listing"
        description={query.error.message}
        onRetry={() => void query.refetch()}
      />
    );
  }
  if (!isEditable(query.data.status)) {
    return (
      <div className="rounded-surface border border-line bg-surface p-6 text-center">
        <h2 className="text-h3 text-ink">This listing can no longer be edited</h2>
        <p className="mt-2 text-small text-ink-muted">
          It is {query.data.status_label.toLowerCase()}. Our team will be in touch if anything
          changes.
        </p>
        <div className="mt-5 flex justify-center gap-3">
          <LinkButton href="/watched?tab=listings" variant="secondary">
            My listings
          </LinkButton>
          <LinkButton href="/sell/list" variant="primary">
            Start a new listing
          </LinkButton>
        </div>
      </div>
    );
  }
  return <ListingWizardForm key={query.data.id} initial={query.data} prefs={prefs} />;
}

function ResumeLatest({ prefs }: { prefs: ListingFormPrefs }) {
  const [choice, setChoice] = useState<"ask" | "resume" | "new">("ask");
  const query = useMySubmissions();

  /*
   * Freeze the draft decision on the first result. The form invalidates this
   * query on every save, and a live `latest` would flip a fresh wizard into the
   * "continue your draft?" prompt right after it created that draft.
   * (Adjusting state during render — React's pattern for derived-once state.)
   */
  const [resolved, setResolved] = useState(false);
  const [latest, setLatest] = useState<ListingSubmission | null>(null);
  if (!resolved && !query.isPending) {
    // A failed lookup shouldn't block listing — just start fresh.
    const drafts = (query.data ?? []).filter((s) => isEditable(s.status));
    setLatest(drafts[0] ?? null);
    setResolved(true);
  }
  if (!resolved) return <LoadingCard />;

  if (latest && choice === "ask") {
    return (
      <div className="rounded-surface border border-line bg-surface p-6 shadow-card md:p-8">
        <h2 className="text-h2 text-ink">
          {latest.status === "needs_changes" ? "A listing needs your changes" : "Continue your draft?"}
        </h2>
        <p className="mt-2 text-small text-ink-muted">
          {latest.purpose_label} · {latest.address_line_1}
          {latest.city ? `, ${latest.city}` : ""} · last saved {formatDate(latest.updated_at)}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button variant="primary" className="flex-1" onClick={() => setChoice("resume")}>
            Continue your draft
          </Button>
          <Button variant="secondary" onClick={() => setChoice("new")}>
            Start new
          </Button>
        </div>
      </div>
    );
  }

  const initial = choice === "resume" ? latest : null;
  return <ListingWizardForm key={initial?.id ?? "new"} initial={initial} prefs={prefs} />;
}
