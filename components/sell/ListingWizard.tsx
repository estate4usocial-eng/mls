"use client";

import { useState } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button, LinkButton } from "@/components/ui/Button";
import { OptionCardGroup } from "@/components/ui/OptionCard";
import { ErrorState, Skeleton } from "@/components/ui/States";
import { CallMeLeadForm } from "@/components/sell/CallMeLeadForm";
import { ListingWizardForm } from "@/components/sell/ListingWizardForm";
import type { ListingFormPrefs } from "@/components/sell/form";
import { PURPOSE_OPTIONS, purposeLabel } from "@/components/sell/purposeOptions";
import { usePhoneGate } from "@/lib/hooks/usePhoneGate";
import {
  isEditable,
  type ListingSubmission,
  type SubmissionPurpose,
} from "@/lib/api/listingSubmissions";
import { formatDate } from "@/lib/utils/format";
import { useMySubmissions, useSubmission } from "@/lib/queries/submissions";

/**
 * List-your-property entry point.
 *
 * 1. Gate: phone verification via usePhoneGate before the wizard opens.
 * 2. Resolve draft: `?id=` or offer to resume the newest editable draft.
 * 3. Hand off to ListingWizardForm keyed by submission id.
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
          blurb="Share a few details and a HomeAtlas advisor will follow up within one business day."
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
        purposeFromQuery={Boolean(prefs?.purpose)}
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
  purposeFromQuery,
  onSelectPurpose,
  onStart,
  onCallMe,
}: {
  signedIn: boolean;
  purpose: SubmissionPurpose | null;
  purposeFromQuery: boolean;
  onSelectPurpose: (value: SubmissionPurpose) => void;
  onStart: () => void;
  onCallMe: () => void;
}) {
  return (
    <div className="rounded-surface border border-line bg-surface p-6 md:p-8">
      <h2 className="text-h2 text-ink">What are you listing?</h2>
      <p className="mt-2 max-w-xl text-small text-ink-muted">
        Choose a type to continue. Our team reviews every submission before it publishes.
        {signedIn
          ? " We’ll confirm your phone number first so buyer inquiries reach a real person."
          : " Sign in and confirm your phone number to get started."}
      </p>

      {purposeFromQuery && purpose && (
        <p className="mt-4 inline-flex rounded-control bg-navy-tint px-3 py-1.5 text-caption font-medium text-navy">
          Starting a {purposeLabel(purpose).toLowerCase()} listing
        </p>
      )}

      <div className="mt-6">
        <OptionCardGroup
          name="list-intro-purpose"
          label="Listing type"
          options={PURPOSE_OPTIONS}
          value={purpose}
          onChange={onSelectPurpose}
        />
      </div>

      <Button
        variant="primary"
        size="lg"
        className="mt-6 w-full sm:w-auto sm:min-w-48"
        onClick={onStart}
        disabled={!purpose}
      >
        Get started
      </Button>

      <p className="mt-4 text-caption text-ink-muted">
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
    <div
      className="space-y-4 rounded-surface border border-line bg-surface p-6"
      role="status"
      aria-label="Loading"
    >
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
      <div className="rounded-surface border border-line bg-surface p-6">
        <h2 className="text-h3 text-ink">This listing can no longer be edited</h2>
        <p className="mt-2 text-small text-ink-muted">
          It is {query.data.status_label.toLowerCase()}. Our team will be in touch if anything
          changes.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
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

  const [resolved, setResolved] = useState(false);
  const [latest, setLatest] = useState<ListingSubmission | null>(null);
  if (!resolved && !query.isPending) {
    const drafts = (query.data ?? []).filter((s) => isEditable(s.status));
    setLatest(drafts[0] ?? null);
    setResolved(true);
  }
  if (!resolved) return <LoadingCard />;

  if (latest && choice === "ask") {
    return (
      <div className="rounded-surface border border-line bg-surface p-6 md:p-8">
        <h2 className="text-h2 text-ink">
          {latest.status === "needs_changes" ? "A listing needs your changes" : "Continue your draft?"}
        </h2>
        <p className="mt-2 text-small text-ink-muted">
          {latest.purpose_label} · {latest.address_line_1}
          {latest.city ? `, ${latest.city}` : ""} · last saved {formatDate(latest.updated_at)}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button variant="primary" className="min-w-40" onClick={() => setChoice("resume")}>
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
