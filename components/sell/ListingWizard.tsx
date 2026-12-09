"use client";

import { useState } from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button, LinkButton } from "@/components/ui/Button";
import { ErrorState, Skeleton } from "@/components/ui/States";
import { ListCard } from "@/components/sell/ListField";
import { ListingWizardForm } from "@/components/sell/ListingWizardForm";
import type { ListingFormPrefs } from "@/components/sell/form";
import { usePhoneGate } from "@/lib/hooks/usePhoneGate";
import { isEditable, type ListingSubmission } from "@/lib/api/listingSubmissions";
import { formatDate } from "@/lib/utils/format";
import { useMySubmissions, useSubmission } from "@/lib/queries/submissions";

/**
 * List-your-assignment entry point (assignments are the only listing type).
 *
 * 1. Gate: phone verification via usePhoneGate before the wizard opens.
 * 2. Resolve draft: `?id=` or offer to resume the newest editable draft.
 * 3. Hand off to ListingWizardForm keyed by submission id.
 *
 * `prefs` come from address query params for a smooth handoff.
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
  const active = Boolean(user) && (started || verified);

  const effectivePrefs: ListingFormPrefs = { ...prefs, purpose: "assignment" };

  if (!active) {
    return <IntroCard signedIn={Boolean(user)} onStart={() => gate(() => setStarted(true))} />;
  }

  return submissionId ? (
    <ResumeById id={submissionId} prefs={effectivePrefs} />
  ) : (
    <ResumeLatest prefs={effectivePrefs} />
  );
}

function IntroCard({ signedIn, onStart }: { signedIn: boolean; onStart: () => void }) {
  return (
    <ListCard
      title="List your pre-construction assignment"
      description={
        signedIn
          ? "We’ll confirm your phone number first so buyer enquiries reach a real person."
          : "Sign in and confirm your phone number to continue, so buyer enquiries reach a real person."
      }
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2 rounded-b-surface border-t border-line bg-surface-alt px-4 py-3 sm:px-5">
          <Button
            variant="primary"
            size="sm"
            className="min-w-36"
            onClick={onStart}
          >
            Get started
          </Button>
        </div>
      }
    >
      <ul className="grid min-w-0 gap-2 text-[13px] text-ink-soft sm:grid-cols-3">
        <li className="min-w-0 rounded-control border border-line bg-surface-alt px-3 py-2.5">
          <span className="block text-[15px] font-semibold text-ink">Contract details</span>
          Project, builder, unit and key dates
        </li>
        <li className="min-w-0 rounded-control border border-line bg-surface-alt px-3 py-2.5">
          <span className="block text-[15px] font-semibold text-ink">Pricing</span>
          Asking price, deposit paid and assignment fee
        </li>
        <li className="min-w-0 rounded-control border border-line bg-surface-alt px-3 py-2.5">
          <span className="block text-[15px] font-semibold text-ink">Photos and plans</span>
          Renderings, floor plans and declarations
        </li>
      </ul>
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
        <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-ink">
          This listing can no longer be edited
        </h2>
        <p className="mt-2 text-[13px] text-ink-muted">
          It is {query.data.status_label.toLowerCase()}. Our team will be in touch if anything
          changes.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <LinkButton href="/watched?tab=listings" variant="secondary">
            My listings
          </LinkButton>
          <LinkButton href="/sell/list" variant="primary">
            List another assignment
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
        <p className="text-[15px] text-ink">
          {latest.purpose_label} · {latest.address_line_1}
          {latest.city ? `, ${latest.city}` : ""}
        </p>
      </ListCard>
    );
  }

  const initial = choice === "resume" ? latest : null;
  return <ListingWizardForm key={initial?.id ?? "new"} initial={initial} prefs={prefs} />;
}
