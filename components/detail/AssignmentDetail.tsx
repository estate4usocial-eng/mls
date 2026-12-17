import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { SimilarAssignments } from "@/components/assignments/SimilarAssignments";
import { Gallery } from "@/components/property/Gallery";
import { InquiryForm } from "@/components/property/InquiryForm";
import { absoluteUrl, breadcrumbJsonLd, JsonLd } from "@/components/seo/JsonLd";
import { AssignmentDocuments } from "@/components/assignments/AssignmentDocuments";
import { AmenityCards, CheckSection, IncentiveHighlight } from "@/components/precon/PreconDetailSections";
import { PreconFacts, type PreconFactGroup } from "@/components/precon/PreconFacts";
import { ShareButton } from "@/components/property/ListingShareActions";
import { assignmentPublicId } from "@/lib/precon/publicId";
import { CommunityPanel } from "@/components/property/CommunityPanel";
import { PropertyTabs, type PropertyTab } from "@/components/property/PropertyTabs";
import { SchoolsPanel } from "@/components/property/SchoolsPanel";
import { ViewOnMapLink } from "@/components/property/ViewOnMapLink";
import { isCondoApartment } from "@/components/sell/form";
import { geocodePlace } from "@/lib/api/geo";
import { assignmentMapHref } from "@/lib/map/mapLink";
import { geocodeCandidates, isInOntarioArea } from "@/lib/precon/geocode";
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

/**
 * A pin from the address, for a listing saved without one and not linked to
 * a project. Each street of an intersection, then the postal code; never just
 * the city (schools near the city centre would be the wrong schools).
 * Lookups are cached for a day.
 */
async function lookupPin(listing: PublicListing): Promise<{ latitude: number; longitude: number } | null> {
  const where = [listing.city.trim(), "Ontario"].filter(Boolean).join(", ");
  const queries = geocodeCandidates(listing.addressLine1, listing.city).filter((query) => query !== where);
  if (listing.postalCode.trim()) queries.push(`${listing.postalCode.trim()}, ${where}`);
  for (const query of queries) {
    try {
      const hit = (await geocodePlace(query))[0];
      if (hit && isInOntarioArea(hit.latitude, hit.longitude)) return { latitude: hit.latitude, longitude: hit.longitude };
    } catch {
      // Try the next query; the page works without a pin.
    }
  }
  return null;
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

/**
 * Laid out like a for-sale / for-rent listing and the pre-con page: gallery,
 * price header, sticky tabs and the enquiry form beside them. Tabs the seller
 * (or the linked project) has nothing for are hidden.
 */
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
  const condo = isCondoApartment(listing.propertyType);
  // The listing's own pin; without one, the linked project's (the unit is
  // in that project), else a lookup of the address. The backend also fills a
  // missing pin in the background, so the lookup is only needed once.
  const ownPin = listing.latitude !== null && listing.longitude !== null;
  const projectPin = project?.latitude != null && project?.longitude != null;
  const pin = ownPin
    ? { latitude: listing.latitude, longitude: listing.longitude }
    : projectPin
      ? { latitude: project.latitude, longitude: project.longitude }
      : await lookupPin(listing);
  const latitude = pin?.latitude ?? null;
  const longitude = pin?.longitude ?? null;
  const hasLocation = latitude !== null && longitude !== null;
  // Map search shows the pin the backend has stored; a looked-up one only centres the map.
  const mapHref = assignmentMapHref({ id: listing.id, latitude, longitude });
  // The seller's own lists first; the linked project's fill the gaps.
  const incentives = listing.incentives.length ? listing.incentives : (project?.incentives ?? []);
  const features = listing.keyFeatures.length
    ? [{ items: listing.keyFeatures }]
    : [
        { heading: "Interior", items: project?.interiorFeatures ?? [] },
        { heading: "Exterior", items: project?.exteriorFeatures ?? [] },
      ];
  const amenities = listing.amenities.length ? listing.amenities : (project?.amenities ?? []);
  const hasDocuments = Object.values(listing.documents).some((count) => count > 0);
  const hasFeatures = features.some((group) => group.items.length > 0);

  const tabs: PropertyTab[] = [
    {
      id: "overview",
      label: "Overview",
      content: (
        <div className="space-y-8">
          {listing.description ? (
            <section>
              <h2 className="mb-3 text-[18px] font-semibold text-ink">About this assignment</h2>
              <p className="whitespace-pre-line text-[14px] leading-relaxed text-ink-muted">{listing.description}</p>
            </section>
          ) : null}
          <AssignmentDetailsTable listing={listing} project={project} condo={condo} />
          {listing.preconProjectId ? (
            <p className="text-small">
              <Link
                href={preconPath(listing.preconProjectId, listing.projectName)}
                className="font-medium text-navy underline underline-offset-2"
              >
                See the {listing.projectName || "project"} page
              </Link>
            </p>
          ) : null}
        </div>
      ),
    },
    {
      id: "incentives",
      label: "Incentives",
      available: incentives.length > 0,
      content: (
        <CheckSection
          id="incentive-list"
          title="Incentives"
          description={listing.incentives.length ? undefined : "Offered by the builder for this project."}
          tone="gold"
          groups={[{ items: incentives }]}
        />
      ),
    },
    {
      id: "features",
      label: "Features & Finishes",
      available: hasFeatures,
      content: <CheckSection id="feature-list" title="Key features & finishes" groups={features} />,
    },
    {
      id: "amenities",
      label: "Amenities",
      available: amenities.length > 0,
      content: <AmenityCards amenities={amenities} highlights={[]} nearby={[]} />,
    },
    {
      id: "documents",
      label: "Documents",
      available: hasDocuments,
      content: <AssignmentDocuments listingId={listing.id} documents={listing.documents} />,
    },
    {
      id: "schools",
      label: "Schools",
      available: hasLocation,
      content: <SchoolsPanel latitude={latitude ?? 0} longitude={longitude ?? 0} />,
    },
    {
      id: "community",
      label: "Community",
      available: Boolean(listing.city || hasLocation),
      content: (
        <CommunityPanel
          city={listing.city || null}
          neighbourhood={project?.neighbourhood ?? null}
          postalCode={listing.postalCode || null}
          address={[listing.addressLine1, listing.addressLine2].filter(Boolean).join(", ") || null}
          latitude={latitude}
          longitude={longitude}
        />
      ),
    },
  ];

  return (
    <article className="min-w-0 overflow-x-clip pb-8">
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "RealEstateListing",
            name: `${title} assignment`,
            description: describe(listing),
            url: absoluteUrl(canonical),
            ...(listing.publishedAt ? { datePosted: listing.publishedAt } : {}),
            ...(listing.photos.length ? { image: listing.photos } : {}),
            ...(listing.askingPrice
              ? { offers: { "@type": "Offer", price: listing.askingPrice, priceCurrency: "CAD" } }
              : {}),
          },
          breadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "Assignments", path: "/listings?transaction_type=assignment" },
            { name: title, path: canonical },
          ]),
        ]}
      />

      <div className="container-page pt-3 sm:pt-4">
        <nav aria-label="Breadcrumb" className="mb-1 sm:mb-2">
          <Link
            href="/listings?transaction_type=assignment"
            className="inline-flex items-center gap-1.5 text-small text-ink-muted transition-colors hover:text-ink"
          >
            ← Back to assignments
          </Link>
        </nav>
      </div>

      <PropertyTabs
        hero={
          photos.length > 0 ? (
            <Gallery images={photos.map((url) => ({ url, category: null, isPreferred: false }))} address={title} />
          ) : (
            <PhotoPlaceholder title={title} />
          )
        }
        lead={
          <header>
            <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
              <div className="min-w-0">
                <h1 className="text-[1.5rem] font-semibold leading-tight text-ink sm:text-[1.75rem]">
                  {title}
                  {showCity ? <span className="text-ink-muted">, {listing.city}</span> : null}
                </h1>
                {address ? <p className="mt-1 text-[14px] text-ink-muted">{address}</p> : null}
                <ul className="mt-3 flex flex-wrap gap-2" aria-label="Listing">
                  <HeaderPill strong>Assignment</HeaderPill>
                  {listing.sourceLabel ? <HeaderPill>Listed by {listing.sourceLabel.toLowerCase()}</HeaderPill> : null}
                  {listing.ownership ? <HeaderPill>{listing.ownership}</HeaderPill> : null}
                </ul>
              </div>
              <div className="sm:text-right">
                <p className="text-[12px] text-ink-muted">Listing price</p>
                <p className="text-[1.75rem] font-semibold leading-tight text-ink sm:text-[2rem]">
                  {listing.askingPrice ? formatPrice(listing.askingPrice) : "Price on request"}
                </p>
              </div>
            </div>
            <IncentiveHighlight items={incentives} href="#incentives" />

            <dl className="mt-4 flex flex-wrap gap-2 sm:gap-3">
              <StatPill label="Bedrooms" value={listing.beds !== null ? formatNumber(listing.beds) : null} />
              <StatPill label="Bathrooms" value={listing.baths !== null ? formatNumber(listing.baths) : null} />
              <StatPill label="Sq Ft" value={listing.sqft ? formatNumber(listing.sqft) : null} />
              {condo ? (
                <StatPill label="Floor" value={listing.floors || null} />
              ) : (
                <StatPill label="Storeys" value={listing.storeys !== null ? formatNumber(listing.storeys) : null} />
              )}
              <StatPill label="Closing" value={listing.occupancyDate ? formatDate(listing.occupancyDate) : null} />
            </dl>

            <div className="mt-4 flex flex-wrap items-center gap-2 sm:gap-3">
              {listing.propertyType ? (
                <span className="inline-flex items-center gap-2 rounded-xl bg-surface-alt px-3.5 py-2.5 text-[14px] sm:px-4">
                  <span className="font-semibold text-ink">{listing.propertyType}</span>
                </span>
              ) : null}
              <Link
                href="/listings?transaction_type=assignment"
                className="inline-flex max-w-full items-center gap-2 rounded-xl bg-gold px-3.5 py-2.5 text-[13px] font-bold text-navy hover:bg-gold-deep sm:px-5"
              >
                <span className="sm:hidden">Similar assignments</span>
                <span className="hidden sm:inline">Browse Similar Assignments</span>
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="shrink-0">
                  <path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" />
                </svg>
              </Link>
            </div>
          </header>
        }
        actions={
          <>
            {mapHref ? <ViewOnMapLink href={mapHref} /> : null}
            <ShareButton title={`${title} assignment`} url={absoluteUrl(canonical)} />
          </>
        }
        aside={<InquiryForm listingKey={assignmentLeadKey(listing.id)} address={title} variant="assignment" />}
        footnote={
          <p className="mt-10 text-caption text-ink-subtle">
            Assignment listings are submitted by their owners, agents or builders and reviewed by our team. They are not
            MLS® listings. Confirm all details, including the builder&apos;s assignment terms, before you buy.
          </p>
        }
        tabs={tabs}
      />

      <div className="container-page">
        <Suspense fallback={null}>
          <SimilarAssignments id={listing.id} />
        </Suspense>
      </div>
    </article>
  );
}

function HeaderPill({ children, strong = false }: { children: React.ReactNode; strong?: boolean }) {
  return (
    <li
      className={
        strong
          ? "rounded-full bg-navy px-3 py-1 text-[12px] font-semibold text-white"
          : "rounded-full border border-line bg-surface-alt px-3 py-1 text-[12px] font-medium text-ink"
      }
    >
      {children}
    </li>
  );
}

function StatPill({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div className="inline-flex items-center gap-2 rounded-xl bg-surface-alt px-3.5 py-2.5 sm:px-4">
      <dd className="text-[14px] font-semibold text-ink">{value}</dd>
      <dt className="text-[12px] text-ink-muted">{label}</dt>
    </div>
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
 * Contract and building details in two-column groups, like a listing's
 * details card. The seller's figures first, then the linked project's builder
 * details where the seller left them out. A condo shows its floor and locker,
 * any other home its storeys and garage; empty fields are left out.
 */
function AssignmentDetailsTable({
  listing,
  project,
  condo,
}: {
  listing: PublicListing;
  project: PreconProjectDetail | null;
  condo: boolean;
}) {
  const money = (value: number | null) => (value !== null && value > 0 ? formatPrice(value) : null);
  const maintenance =
    listing.maintenanceFees !== null && listing.maintenanceFees > 0
      ? `${formatPrice(listing.maintenanceFees)}/month`
      : listing.maintenanceFees === 0
        ? "None"
        : (project?.maintenanceFees ?? null);
  const groups: PreconFactGroup[] = [
    {
      title: "Home & pricing",
      facts: [
        { label: "Listing ID", value: assignmentPublicId(listing.id) },
        { label: "Home type", value: listing.propertyType || null },
        { label: "Bedrooms", value: listing.beds !== null ? formatNumber(listing.beds) : null },
        { label: "Bathrooms", value: listing.baths !== null ? formatNumber(listing.baths) : null },
        { label: "Size", value: listing.sqft ? `${formatNumber(listing.sqft)} sq ft` : null },
        { label: "Deposit paid", value: money(listing.depositPaid) },
        { label: "Signing amount", value: money(listing.signingAmount) ?? project?.signingAmount ?? null },
        { label: "Assignment fee", value: money(listing.assignmentFee) },
        { label: "Lot size", value: condo ? null : listing.lotSize || null },
        {
          label: "Storeys",
          value: condo ? null : listing.storeys !== null ? formatNumber(listing.storeys) : (project?.stories ?? null),
        },
        { label: "Garage", value: condo ? null : listing.garage || null },
        { label: "Parking", value: listing.parking || null },
        { label: "Locker", value: condo ? listing.locker || null : null },
        { label: "Floors", value: condo ? listing.floors || null : null },
        { label: "Maintenance fee", value: maintenance },
      ],
    },
    {
      title: "Project",
      facts: [
        { label: "Project", value: listing.projectName || null },
        { label: "Builder", value: listing.builderName || null },
        { label: "Occupancy / closing", value: listing.occupancyDate ? formatDate(listing.occupancyDate) : null },
        { label: "Listed on", value: listing.publishedAt ? formatDate(listing.publishedAt) : null },
      ],
    },
  ];
  return <PreconFacts groups={groups} title="Assignment details" flow="rows" />;
}
