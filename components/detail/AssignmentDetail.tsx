import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { SimilarAssignments } from "@/components/assignments/SimilarAssignments";
import { Gallery } from "@/components/property/Gallery";
import { InquiryForm } from "@/components/property/InquiryForm";
import { absoluteUrl, breadcrumbJsonLd, JsonLd } from "@/components/seo/JsonLd";
import { CheckSection } from "@/components/precon/PreconDetailSections";
import { Badge } from "@/components/ui/Badge";
import { KeyFacts, SectionCard } from "@/components/ui/SectionCard";
import {
  assignmentLeadKey,
  assignmentPath,
  assignmentTitle,
  getPublicAssignment,
  type PublicListing,
} from "@/lib/api/assignments";
import { ApiError } from "@/lib/api/client";
import { getPreconProject, type PreconProjectDetail } from "@/lib/api/preconstruction";
import { preconPath } from "@/lib/seo/urls";
import { formatDate, formatNumber, formatPrice } from "@/lib/utils/format";

/** Null for missing/invalid ids and upstream failures — never crash the whole page. */
async function load(segment: string): Promise<PublicListing | null> {
  const id = Number(/^(\d+)(?:-|$)/.exec(segment)?.[1]);
  if (!Number.isInteger(id) || id <= 0) return null;
  try {
    return await getPublicAssignment(id);
  } catch (error) {
    if (error instanceof ApiError && error.isNotFound) return null;
    // Temporary listing-service outages should not take down the chrome.
    console.error("Assignment load failed:", error);
    return null;
  }
}

/** The linked pre-construction project fills builder details, incentives and features. Optional. */
async function loadProject(id: number | null): Promise<PreconProjectDetail | null> {
  if (!id) return null;
  try {
    return await getPreconProject(id);
  } catch (error) {
    if (!(error instanceof ApiError && error.isNotFound)) console.error("Assignment project load failed:", error);
    return null;
  }
}

function describe(listing: PublicListing): string {
  const parts = [
    `${listing.propertyType || "Home"} assignment in ${listing.city}`,
    listing.builderName ? `by ${listing.builderName}` : null,
    listing.askingPrice ? `asking ${formatPrice(listing.askingPrice)}` : null,
    listing.occupancyDate ? `occupancy ${formatDate(listing.occupancyDate)}` : null,
  ].filter(Boolean);
  return `${parts.join(", ")}.`;
}

/** `id` is the part of /property/assignment-{id} after the prefix. */
export async function assignmentMetadata(id: string): Promise<Metadata> {
  let listing: PublicListing | null = null;
  try {
    listing = await load(id);
  } catch {
    return { title: "Assignment unavailable" };
  }
  if (!listing) return { title: "Assignment not found" };
  const title = `${assignmentTitle(listing)} assignment, ${listing.city}`;
  const description = describe(listing);
  return {
    title,
    description,
    alternates: { canonical: assignmentPath(listing) },
    openGraph: {
      title,
      description,
      url: assignmentPath(listing),
      ...(listing.photos[0] ? { images: [{ url: listing.photos[0] }] } : {}),
    },
  };
}

export async function AssignmentDetail({ segment }: { segment: string }) {
  const listing = await load(segment);
  if (!listing) notFound();
  // Bare ids and stale slugs 308 to the canonical slug.
  const canonical = assignmentPath(listing);
  if (`/property/assignment-${segment}` !== canonical) permanentRedirect(canonical);
  const project = await loadProject(listing.preconProjectId);

  const title = assignmentTitle(listing);
  const showCity = listing.city && !title.toLowerCase().includes(listing.city.toLowerCase());
  const address = [listing.addressLine1, listing.addressLine2, listing.city].filter(Boolean).join(", ");
  // The seller's photos first; otherwise the project's renderings.
  const photos = listing.photos.length ? listing.photos : (project?.images ?? []);
  const ownership = listing.ownershipTitle || project?.ownershipType || null;
  const tags = [
    "Assignment",
    listing.sourceLabel ? `Listed by ${listing.sourceLabel.toLowerCase()}` : null,
    ownership,
  ].filter((tag): tag is string => Boolean(tag));

  return (
    <article className="container-page py-8">
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "RealEstateListing",
            name: `${title} assignment`,
            description: describe(listing),
            url: absoluteUrl(assignmentPath(listing)),
            ...(listing.publishedAt ? { datePosted: listing.publishedAt } : {}),
            ...(listing.photos.length ? { image: listing.photos } : {}),
            ...(listing.askingPrice
              ? { offers: { "@type": "Offer", price: listing.askingPrice, priceCurrency: "CAD" } }
              : {}),
          },
          breadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "Assignments", path: "/listings?transaction_type=assignment" },
            { name: title, path: assignmentPath(listing) },
          ]),
        ]}
      />

      <nav aria-label="Breadcrumb" className="mb-5">
        <Link href="/listings?transaction_type=assignment" className="text-small text-ink-muted transition-colors hover:text-ink">
          ← Back to assignments
        </Link>
      </nav>

      {photos.length > 0 ? (
        <Gallery images={photos.map((url) => ({ url, category: null, isPreferred: false }))} address={title} />
      ) : (
        <PhotoPlaceholder title={title} />
      )}

      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-6">
          <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <h1 className="text-h1 text-ink">
                {title}
                {showCity ? <span className="text-ink-muted">, {listing.city}</span> : null}
              </h1>
              {address && <p className="mt-1 text-small text-ink-muted">{address}</p>}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {tags.map((tag) => (
                  <Badge key={tag} tone="neutral">
                    {tag}
                  </Badge>
                ))}
              </div>
            </div>
            <div className="shrink-0 sm:text-right">
              <p className="text-h2 text-ink">{formatPrice(listing.askingPrice)}</p>
              <p className="text-caption text-ink-muted">Listed price</p>
            </div>
          </header>

          <SectionCard title="Key facts">
            <KeyFacts
              items={[
                { label: "Project", value: listing.projectName || null },
                { label: "Builder", value: listing.builderName || null },
                { label: "Occupancy / closing", value: listing.occupancyDate ? formatDate(listing.occupancyDate) : null },
                { label: "Home type", value: listing.propertyType || null },
                { label: "Bedrooms", value: listing.beds !== null ? formatNumber(listing.beds) : null },
                { label: "Bathrooms", value: listing.baths !== null ? formatNumber(listing.baths) : null },
                { label: "Size", value: listing.sqft ? `${formatNumber(listing.sqft)} sq ft` : null },
                { label: "Listed on", value: listing.publishedAt ? formatDate(listing.publishedAt) : null },
              ]}
            />
            {listing.preconProjectId && (
              <p className="mt-4 text-small">
                <Link
                  href={preconPath(listing.preconProjectId, listing.projectName)}
                  className="font-medium text-navy underline underline-offset-2"
                >
                  See the {listing.projectName || "project"} page
                </Link>
              </p>
            )}
          </SectionCard>

          {listing.description && (
            <SectionCard title="About this assignment">
              <p className="whitespace-pre-line text-body leading-relaxed text-ink-soft">{listing.description}</p>
            </SectionCard>
          )}

          <AssignmentDetailsTable listing={listing} project={project} />

          {project ? (
            <>
              <CheckSection
                id="incentives"
                title="Included incentives"
                description="Offered by the builder for this project."
                tone="gold"
                groups={[{ items: project.incentives }]}
              />
              <CheckSection
                id="features"
                title="Key features"
                groups={[
                  { heading: "Interior", items: project.interiorFeatures },
                  { heading: "Exterior", items: project.exteriorFeatures },
                ]}
              />
            </>
          ) : null}

          <p className="text-caption text-ink-subtle">
            Assignment listings are submitted by their owners, agents or builders and reviewed by our team. They are not
            MLS® listings. Confirm all details, including the builder&apos;s assignment terms, before you buy.
          </p>
        </div>

        <aside className="lg:sticky lg:top-28 lg:h-fit">
          <InquiryForm listingKey={assignmentLeadKey(listing.id)} address={title} variant="assignment" />
        </aside>
      </div>

      <Suspense fallback={null}>
        <SimilarAssignments id={listing.id} />
      </Suspense>
    </article>
  );
}

/** Shown when neither the seller nor the linked project has photos. */
function PhotoPlaceholder({ title }: { title: string }) {
  return (
    <div className="relative flex aspect-[16/7] min-h-48 items-center justify-center overflow-hidden rounded-surface bg-navy">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(201,169,106,0.25),transparent_55%)]" aria-hidden />
      <div className="relative text-center">
        <p className="text-caption font-semibold uppercase tracking-[0.14em] text-gold">Assignment</p>
        <p className="mt-2 text-h2 text-white">{title}</p>
        <p className="mt-1 text-small text-white/60">Photos coming soon</p>
      </div>
    </div>
  );
}

/**
 * Contract and building details. The seller's figures first, then the
 * linked project's builder details where the seller left them out.
 */
function AssignmentDetailsTable({ listing, project }: { listing: PublicListing; project: PreconProjectDetail | null }) {
  const money = (value: number | null) => (value !== null && value > 0 ? formatPrice(value) : null);
  const rows = [
    { label: "Deposit paid", value: money(listing.depositPaid) },
    { label: "Signing amount", value: money(listing.signingAmount) ?? project?.signingAmount ?? null },
    { label: "Assignment fee", value: money(listing.assignmentFee) },
    { label: "Lot size", value: listing.lotSize || (project?.lotSize ? formatNumber(project.lotSize) : null) },
    { label: "Storeys", value: listing.storeys !== null ? formatNumber(listing.storeys) : (project?.stories ?? null) },
    { label: "Garage", value: listing.garage || (project?.garageCount ?? null) },
    { label: "Parking", value: listing.parking || null },
    { label: "Locker", value: listing.locker || null },
    { label: "Floors", value: listing.floors || null },
    {
      label: "Maintenance fee",
      value: listing.maintenanceFees ? `${formatPrice(listing.maintenanceFees)}/month` : (project?.maintenanceFees ?? null),
    },
  ].filter((row): row is { label: string; value: string } => Boolean(row.value));
  if (rows.length === 0) return null;

  return (
    <SectionCard id="details" title="Assignment details" bodyClassName="p-0 sm:p-0">
      <dl className="divide-y divide-line">
        {rows.map((row) => (
          <div key={row.label} className="grid grid-cols-[minmax(0,11rem)_1fr] gap-4 px-5 py-3.5 text-small sm:px-6">
            <dt className="font-medium text-ink-muted">{row.label}</dt>
            <dd className="text-ink">{row.value}</dd>
          </div>
        ))}
      </dl>
    </SectionCard>
  );
}
