"use client";

import { useState } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button, LinkButton } from "@/components/ui/Button";
import { ErrorState, Skeleton } from "@/components/ui/States";
import { OptionCardGroup } from "@/components/ui/OptionCard";
import { ListCard } from "@/components/sell/ListField";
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
import { toast } from "@/lib/ui/toast";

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
  const [localPurpose, setLocalPurpose] = useState<SubmissionPurpose | null>(
    prefs?.purpose ?? null,
  );
  const active = Boolean(user) && (started || verified);

  const effectivePrefs: ListingFormPrefs = {
    ...prefs,
    purpose: localPurpose ?? prefs?.purpose ?? null,
  };

  if (!active) {
    return (
      <IntroCard
        signedIn={Boolean(user)}
        purpose={localPurpose}
        purposeFromQuery={Boolean(prefs?.purpose)}
        onSelectPurpose={setLocalPurpose}
        onStart={() => gate(() => setStarted(true))}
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
}: {
  signedIn: boolean;
  purpose: SubmissionPurpose | null;
  purposeFromQuery: boolean;
  onSelectPurpose: (value: SubmissionPurpose) => void;
  onStart: () => void;
}) {
  return (
    <ListCard
      title="Get started"
      description={
        signedIn
          ? "Choose a listing type. We’ll confirm your phone number first so buyer inquiries reach a real person."
          : "Choose a listing type, then sign in and confirm your phone number to continue."
      }
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2 rounded-b-surface border-t border-line bg-surface-alt px-4 py-3 sm:px-5">
          <Button
            variant="primary"
            size="sm"
            className="min-w-36"
            onClick={() => {
              if (!purpose) {
                toast.error("Choose a listing type to continue.");
                return;
              }
              onStart();
            }}
          >
            Get started
          </Button>
        </div>
      }
    >
      {purposeFromQuery && purpose && (
        <p className="text-caption text-ink-muted">
          Starting a {purposeLabel(purpose).toLowerCase()} listing
        </p>
      )}
      <OptionCardGroup
        name="list-intro-purpose"
        label="What are you listing?"
        options={PURPOSE_OPTIONS}
        value={purpose}
        onChange={onSelectPurpose}
      />
    </ListCard>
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
      <ListCard
        title={latest.status === "needs_changes" ? "Changes requested" : "Resume draft"}
        description={`Last saved ${formatDate(latest.updated_at)}`}
        footer={
          <div className="flex flex-wrap justify-end gap-2 rounded-b-surface border-t border-line bg-surface-alt px-4 py-3 sm:px-5">
            <Button variant="secondary" size="sm" onClick={() => setChoice("new")}>
              Start new
            </Button>
            <Button variant="primary" size="sm" className="min-w-36" onClick={() => setChoice("resume")}>
              Continue draft
            </Button>
          </div>
        }
      >
        <p className="text-small text-ink">
          {latest.purpose_label} · {latest.address_line_1}
          {latest.city ? `, ${latest.city}` : ""}
        </p>
      </ListCard>
    );
  }

  const initial = choice === "resume" ? latest : null;
  return <ListingWizardForm key={initial?.id ?? "new"} initial={initial} prefs={prefs} />;
}
