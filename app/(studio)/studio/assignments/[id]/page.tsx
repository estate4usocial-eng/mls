import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ExternalLink, FileText, ImageOff, Lock } from "lucide-react";
import { StudioBack } from "@/components/studio/chrome";
import { SubmissionReviewPanel } from "@/components/studio/SubmissionReviewPanel";
import { ViewOnlyBanner } from "@/components/studio/StudioAccessProvider";
import { StudioLinkButton } from "@/components/studio/StudioButton";
import { DetailList } from "@/components/studio/assignments/DetailList";
import { SubmissionEditSheet } from "@/components/studio/assignments/SubmissionEditSheet";
import { SubmissionStatusBadge } from "@/components/studio/assignments/SubmissionStatusBadge";
import { Banner } from "@/components/studio/ui/Banner";
import { StatusBadge } from "@/components/studio/ui/Badge";
import { CardSection } from "@/components/studio/ui/Card";
import { PageHeader } from "@/components/studio/ui/PageHeader";
import { ApiError } from "@/lib/api/client";
import { isCondoApartment } from "@/components/sell/form";
import { getReviewSubmission, type ReviewSubmission } from "@/lib/api/studioAdmin";
import { requireStudioPermission } from "@/lib/auth/session";
import { submissionReviewControls } from "@/lib/studio/actionGates";
import { formatDate, formatPrice } from "@/lib/utils/format";

export const metadata: Metadata = { title: "Review submission" };
export const dynamic = "force-dynamic";

const money = (value: number | null) => (value === null ? "—" : formatPrice(value));
const dateOrDash = (value: string | null) => (value ? formatDate(value) : "—");

export default async function ReviewSubmissionPage({ params }: PageProps<"/studio/assignments/[id]">) {
  const session = await requireStudioPermission("submissions.view");
  if (!session) notFound();

  const id = Number.parseInt((await params).id, 10);
  if (!Number.isFinite(id) || id <= 0) notFound();

  let submission: ReviewSubmission;
  try {
    submission = await getReviewSubmission(session.token, id);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    return (
      <div className="space-y-4">
        <StudioBack href="/studio/assignments">Review queue</StudioBack>
        <Banner tone="critical">We couldn&apos;t load this submission. Refresh to try again.</Banner>
      </div>
    );
  }

  // What this viewer may change; hidden controls are refused by the server too.
  const controls = submissionReviewControls(session.user, submission.status, submission.allowedDecisions);
  const photos = submission.media.filter((m) => m.type === "photo");
  const documents = submission.media.filter((m) => m.type !== "photo");
  const isAssignment = submission.purpose === "assignment";
  const bedsBaths = `${submission.bedrooms ?? "—"} / ${submission.bathrooms ?? "—"}`;
  const area = submission.interiorAreaSqft ? `${submission.interiorAreaSqft.toLocaleString("en-CA")} sq ft` : "—";

  const facts: Array<{ label: string; value: string; hint?: string }> = [
    { label: isAssignment ? "Asking (to buyer)" : "Asking price", value: money(submission.askingPrice) },
    ...(isAssignment
      ? [
          { label: "Assignment fee", value: money(submission.assignmentFee), hint: "Shown publicly" },
          { label: "Occupancy", value: dateOrDash(submission.occupancyDate) },
        ]
      : [{ label: "Available from", value: dateOrDash(submission.availableFrom) }]),
    { label: "Beds / baths", value: bedsBaths, hint: area !== "—" ? area : undefined },
  ];

  return (
    <div className="space-y-5">
      <StudioBack href="/studio/assignments">Review queue</StudioBack>

      <PageHeader
        eyebrow="Listings"
        title={submission.title || `Submission #${submission.id}`}
        meta={<SubmissionStatusBadge status={submission.status} label={submission.statusLabel} />}
        description={[
          `#${submission.id}`,
          submission.purposeLabel,
          `submitted ${dateOrDash(submission.submittedAt)}`,
          submission.reviewedAt ? `last reviewed ${formatDate(submission.reviewedAt)}` : "",
          submission.reviewedByEmail ? `by ${submission.reviewedByEmail}` : "",
        ]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <div className="flex flex-wrap gap-2">
            {controls.edit ? <SubmissionEditSheet key={submission.id} submission={submission} /> : null}
            {submission.status === "approved" && isAssignment ? (
              <StudioLinkButton href={`/assignments/${submission.id}`} target="_blank" variant="secondary" size="md">
                <ExternalLink className="h-4 w-4" aria-hidden />
                View public page
              </StudioLinkButton>
            ) : null}
          </div>
        }
      />

      {controls.readOnly ? (
        <ViewOnlyBanner>You can look at this submission, but your role can&apos;t review, edit or delete it.</ViewOnlyBanner>
      ) : null}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,24rem)]">
        <div className="min-w-0 space-y-5">
          {/* Key numbers at a glance */}
          <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {facts.map((fact) => (
              <div key={fact.label} className="min-w-0 rounded-studio-card border border-studio-line bg-white p-[14px] shadow-studio">
                <dt className="truncate text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-studio-muted">{fact.label}</dt>
                <dd className="mt-1.5 truncate text-[1.125rem] font-[650] tracking-[-0.02em] text-studio-ink tabular-nums">{fact.value}</dd>
                {fact.hint ? <dd className="mt-0.5 truncate text-caption text-studio-muted">{fact.hint}</dd> : null}
              </div>
            ))}
          </dl>

          <CardSection
            title="Photos"
            description={photos.length ? `${photos.length} uploaded. Click a photo to open it full size.` : undefined}
            actions={<CountPill value={photos.length} />}
          >
            {photos.length === 0 ? (
              <div className="flex flex-col items-center rounded-[10px] border border-dashed border-studio-line bg-studio-soft px-4 py-8 text-center">
                <ImageOff className="h-5 w-5 text-studio-subtle" aria-hidden />
                <p className="mt-2 text-small text-studio-muted">No photos were uploaded.</p>
              </div>
            ) : (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                {photos.map((photo) => (
                  <li key={photo.id}>
                    <a
                      href={photo.url}
                      target="_blank"
                      rel="noreferrer"
                      className="group block overflow-hidden rounded-[10px] border border-studio-line bg-studio-soft"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photo.url}
                        alt={photo.name}
                        className="aspect-[4/3] w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                        loading="lazy"
                      />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </CardSection>

          {documents.length > 0 ? (
            <CardSection
              title="Floor plans and documents"
              description="Floor plans, features & finishes and the site plan are shown on the public page, view-only, to signed-in visitors with a verified phone. Other (private) documents are never shown."
              actions={<CountPill value={documents.length} />}
            >
              <ul className="divide-y divide-studio-line-soft overflow-hidden rounded-[10px] border border-studio-line">
                {documents.map((doc) => (
                  <li key={doc.id} className="flex items-center gap-3 px-3 py-2.5 text-small">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-studio-soft text-studio-ink-soft" aria-hidden>
                      <FileText className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-studio-ink">{doc.name || "file"}</span>
                      <span className="block truncate text-caption text-studio-muted">{doc.typeLabel}</span>
                    </span>
                    {doc.type === "supporting_document" ? (
                      <span className="shrink-0 text-caption text-studio-muted">
                        <PrivateNote>Private</PrivateNote>
                      </span>
                    ) : (
                      <span className="shrink-0 text-caption text-studio-muted">Public, phone check</span>
                    )}
                    <StudioLinkButton href={doc.url} target="_blank" rel="noreferrer" variant="secondary" size="xs">
                      Open
                    </StudioLinkButton>
                  </li>
                ))}
              </ul>
            </CardSection>
          ) : null}

          <CardSection title="Property" description={controls.edit ? "Buyer-facing details. Use Edit details to correct them." : "Buyer-facing details."}>
            <DetailList
              rows={[
                { label: "Address", value: [submission.address, submission.addressLine2].filter(Boolean).join(", ") },
                { label: "City", value: [submission.city, submission.province, submission.postalCode].filter(Boolean).join(", ") },
                { label: "Property type", value: submission.propertyType },
                ...(isAssignment
                  ? [
                      { label: "Ownership", value: submission.ownershipTitle || "—" },
                      { label: "Bedrooms / bathrooms", value: bedsBaths },
                      // Same layout as the public form: a condo apartment has a
                      // floor and a locker; any other home has storeys and a garage.
                      ...(isCondoApartment(submission.propertyType)
                        ? [
                            { label: "Floor", value: submission.floors || "—" },
                            { label: "Parking", value: submission.parking || "—" },
                            { label: "Locker", value: submission.locker || "—" },
                          ]
                        : [
                            { label: "Storeys", value: submission.storeys == null ? "—" : String(submission.storeys) },
                            { label: "Garage", value: submission.garage || "—" },
                            { label: "Parking", value: submission.parking || "—" },
                            ...(submission.lotSize ? [{ label: "Lot size", value: submission.lotSize }] : []),
                          ]),
                      { label: "Maintenance fees", value: money(submission.maintenanceFees) },
                    ]
                  : [{ label: "Bedrooms / bathrooms", value: bedsBaths }]),
                { label: "Interior area", value: area },
                { label: isAssignment ? "Asking price (to buyer)" : "Asking price", value: money(submission.askingPrice) },
                { label: "Available from", value: dateOrDash(submission.availableFrom) },
              ]}
            />
            {submission.description ? (
              <div className="rounded-[10px] border border-studio-line bg-studio-soft p-[13px]">
                <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-studio-muted">Description</p>
                <p className="mt-1.5 whitespace-pre-line text-small leading-relaxed text-studio-ink">{submission.description}</p>
              </div>
            ) : null}
          </CardSection>

          {isAssignment && (submission.incentives.length || submission.keyFeatures.length || submission.amenities.length) ? (
            <CardSection title="Incentives & features" description="Shown on the public page.">
              {(
                [
                  ["Incentives", submission.incentives],
                  ["Key features & finishes", submission.keyFeatures],
                  ["Amenities", submission.amenities],
                ] as const
              ).map(([label, items]) =>
                items.length ? (
                  <div key={label}>
                    <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-studio-muted">{label}</p>
                    <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-small text-studio-ink">
                      {items.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                ) : null,
              )}
            </CardSection>
          ) : null}

          {isAssignment ? (
            <CardSection
              title="Assignment"
              description={<PrivateNote>The original purchase price is private. Deposit, fee and signing amount are shown publicly.</PrivateNote>}
            >
              <DetailList
                rows={[
                  { label: "Project (as submitted)", value: submission.projectName },
                  { label: "Builder", value: submission.builderName },
                  { label: "Date of agreement", value: dateOrDash(submission.agreementDate) },
                  { label: "Occupancy date", value: dateOrDash(submission.occupancyDate) },
                  { label: "Original purchase price", value: money(submission.originalPurchasePrice) },
                  { label: "Deposit paid", value: money(submission.depositPaid) },
                  { label: "Assignment fee", value: money(submission.assignmentFee) },
                  { label: "Signing amount", value: money(submission.signingAmount) },
                ]}
              />
            </CardSection>
          ) : null}

          <CardSection title="Submitter" description={<PrivateNote>Private contact details.</PrivateNote>}>
            <DetailList
              rows={[
                { label: "Name", value: submission.contactName },
                { label: "Type", value: submission.submitterTypeLabel },
                {
                  label: "Email",
                  value: submission.contactEmail ? (
                    <a href={`mailto:${submission.contactEmail}`} className="text-studio-ink underline-offset-2 hover:underline">
                      {submission.contactEmail}
                    </a>
                  ) : null,
                },
                {
                  label: "Phone",
                  value: submission.contactPhone ? (
                    <a href={`tel:${submission.contactPhone}`} className="text-studio-ink underline-offset-2 hover:underline">
                      {submission.contactPhone}
                    </a>
                  ) : null,
                },
                { label: "Account", value: submission.submittedByEmail ?? "—" },
                { label: "Submitted from", value: submission.submittedIp ?? "—" },
              ]}
            />
            <div className="border-t border-studio-line-soft pt-4">
              <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-studio-muted">Confirmations</p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {isAssignment ? <Consent label="Consent to advertise" value={submission.consentToAdvertise} /> : null}
                <Consent label="Confirms ownership / right to sell" value={submission.ownershipConfirmed} />
                <Consent label="Consents to publication" value={submission.publicationConsent} />
              </ul>
            </div>
            {submission.submittedUserAgent ? (
              <p className="break-all text-caption text-studio-subtle">{submission.submittedUserAgent}</p>
            ) : null}
          </CardSection>
        </div>

        <aside
          aria-label="Review decision"
          className="min-w-0 space-y-4 lg:sticky lg:top-[18px] lg:-mx-1 lg:max-h-[calc(100dvh-36px)] lg:overflow-y-auto lg:px-1 lg:pb-1"
        >
          {!submission.publicationConsent ? (
            <Banner tone="warning" title="No consent to publish">
              The submitter did not consent to publication. Don&apos;t approve until they do.
            </Banner>
          ) : null}
          <SubmissionReviewPanel key={submission.id} submission={submission} />
        </aside>
      </div>
    </div>
  );
}

function CountPill({ value }: { value: number }) {
  return (
    <span className="rounded-full bg-studio-chip px-2 py-0.5 text-[0.6875rem] font-semibold tabular-nums text-studio-muted">
      {value}
    </span>
  );
}

function PrivateNote({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <Lock className="h-3 w-3 shrink-0" aria-hidden />
      {children}
    </span>
  );
}

function Consent({ label, value }: { label: string; value: boolean }) {
  return (
    <li>
      <StatusBadge tone={value ? "success" : "danger"}>
        {label}: {value ? "Yes" : "No"}
      </StatusBadge>
    </li>
  );
}
