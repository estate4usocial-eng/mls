import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { ListingActionBar } from "@/components/listing/ListingActionBar";
import { PreconActivityTracker } from "@/components/precon/PreconActivityTracker";
import { PreconFacts, type PreconFactGroup } from "@/components/precon/PreconFacts";
import { BuyerInfoSection } from "@/components/precon/PreconSections";
import {
  AmenityCards,
  CheckSection,
  ClosingCta,
  DepositSchedule,
  EnquiryBand,
  HomeTypeCards,
  IncentiveHighlight,
  ProjectDetailsTable,
  type SiteContact,
} from "@/components/precon/PreconDetailSections";
import { PreconDocumentCards } from "@/components/precon/PreconDocumentCards";
import { SimilarPrecon } from "@/components/precon/SimilarPrecon";
import { ProjectAssignments } from "@/components/assignments/ProjectAssignments";
import { BackToListingsLink } from "@/components/property/BackToListingsLink";
import { CommunityPanel } from "@/components/property/CommunityPanel";
import { Gallery } from "@/components/property/Gallery";
import { LISTING_ACTION_CLASS, ShareButton } from "@/components/property/ListingShareActions";
import { PropertyTabs, type PropertyTab } from "@/components/property/PropertyTabs";
import { SchoolsPanel } from "@/components/property/SchoolsPanel";
import { absoluteUrl, JsonLd } from "@/components/seo/JsonLd";
import { ArticleBody } from "@/components/studio/ArticleBody";
import { Skeleton } from "@/components/ui/States";
import { ApiError } from "@/lib/api/client";
import {
  getPreconProject,
  salesStageLabel,
  type PreconProjectDetail,
} from "@/lib/api/preconstruction";
import {
  parsePreconSegment,
  preconCanonical,
  preconDescription,
  preconJsonLd,
} from "@/lib/precon/seo";
import { preconMapHref } from "@/lib/precon/mapLink";
import { groupByHomeType } from "@/lib/precon/parse";
import { getChromeDocument } from "@/lib/site/load";
import { formatDate, formatPrice, formatSqft } from "@/lib/utils/format";

/**
 * Mirrors the property detail route's error handling: null only when the
 * backend genuinely reports the project is missing. A network or 5xx failure
 * is re-thrown so the error boundary shows "something went wrong" rather than
 * claiming the project does not exist.
 */
async function load(segment: string): Promise<PreconProjectDetail | null> {
  const id = parsePreconSegment(segment);
  if (id === null) return null;
  try {
    return await getPreconProject(id);
  } catch (error) {
    if (error instanceof ApiError && error.isNotFound) return null;
    throw error;
  }
}

/** `id` is the part of /property/precon-{id} after the prefix. */
export async function preconMetadata(id: string): Promise<Metadata> {
  let project: PreconProjectDetail | null = null;
  try {
    project = await load(id);
  } catch {
    return { title: "Project unavailable" };
  }
  if (!project) return { title: "Project not found" };

  const title = project.seoTitle ?? project.title;
  const description = preconDescription(project);
  return {
    title,
    description,
    alternates: { canonical: preconCanonical(project) },
    openGraph: {
      title,
      description,
      url: preconCanonical(project),
      ...(project.images[0] ? { images: [{ url: project.images[0] }] } : {}),
    },
  };
}

/** Brokerage phone / email for the call-to-action buttons; the page works without them. */
async function loadContact(): Promise<SiteContact | null> {
  try {
    return (await getChromeDocument())?.contact ?? null;
  } catch {
    return null;
  }
}

export async function PreconDetail({ segment }: { segment: string }) {
  const [project, contact] = await Promise.all([load(segment), loadContact()]);
  if (!project) notFound();

  // `/property/precon-{id}-{slug}` is canonical; the bare id (old links) or a
  // stale slug 308s to it so ranking signals collect on one URL.
  const canonical = preconCanonical(project);
  if (`/property/precon-${segment}` !== canonical) permanentRedirect(canonical);

  const stage = salesStageLabel(project.salesStage);
  const price = project.priceDisplay ?? (project.price ? formatPrice(project.price) : null);
  const unit = project.areaUnit;
  const hasLocation = project.latitude !== null && project.longitude !== null;
  const sizeLabel = project.areaRange ? `${project.areaRange} ${unit}` : project.area ? formatSqft(project.area) : null;
  const typeFeatures = project.homeCollections.some((type) => type.keyFeatures.length > 0);
  const incentiveGroups = groupByHomeType(project.incentives, project.homeCollections, (type) => type.incentives);
  const featureGroups = [
    { heading: "Interior", items: project.interiorFeatures },
    { heading: "Exterior", items: project.exteriorFeatures },
    ...(typeFeatures ? groupByHomeType([], project.homeCollections, (type) => type.keyFeatures) : []),
  ];
  const homeTypeNames = project.homeCollections.map((type) => type.name).filter(Boolean);
  const address =
    [project.address, project.address?.includes(project.city ?? "\u0000") ? null : project.city].filter(Boolean).join(", ") ||
    project.location;
  const hasDocuments = Object.values(project.documents).some(Boolean) || project.attachmentsDocuments.length > 0;
  const hasPricing =
    project.homeCollections.length > 0 ||
    project.depositPlans.length > 0 ||
    incentiveGroups.some((group) => group.items.length > 0);
  const mapHref = preconMapHref(project);
  const allIncentives = [...project.incentives, ...project.homeCollections.flatMap((type) => type.incentives)];
  const hasAmenities =
    project.amenities.length > 0 || project.communityHighlights.length > 0 || project.nearbyPlaces.length > 0;

  const facts: PreconFactGroup[] = [
    {
      title: "Project",
      facts: [
        { label: "Developer", value: project.developer },
        { label: "Sales stage", value: stage },
        { label: "Home types", value: (homeTypeNames.length ? homeTypeNames : project.propertyTypes).join(", ") || null },
        { label: "Style", value: project.propertyStyle },
        { label: "Ownership", value: project.ownershipType },
        { label: "Closing", value: project.occupancy },
        { label: "Community", value: project.neighbourhood },
        { label: "City", value: project.city },
      ],
    },
    {
      title: "Pricing",
      facts: [
        { label: "Starting from", value: price },
        { label: "Signing amount", value: project.signingAmount },
        { label: "Total deposit", value: project.depositTotal },
        { label: "Maintenance fees", value: project.maintenanceFees },
      ],
    },
    {
      title: "Homes",
      facts: [
        { label: "Bedrooms", value: project.bedroomRange },
        { label: "Bathrooms", value: project.bathroomRange },
        { label: "Size", value: sizeLabel },
        { label: "Lot size", value: project.lotSize ? `${project.lotSize.toLocaleString("en-CA")}` : null },
        { label: "Garage / parking", value: project.garageCount },
        { label: "Storeys", value: project.stories },
        { label: "Basement", value: project.basement },
      ],
    },
  ];

  const tabs: PropertyTab[] = [
    {
      id: "overview",
      label: "Overview",
      content: (
        <div className="space-y-8">
          <HomeTypeCards types={project.homeCollections} />
          <PreconFacts groups={facts} />
          {(project.overviewHtml || project.excerpt) && (
            <section>
              <h2 className="mb-3 text-[18px] font-semibold text-ink">Description</h2>
              {project.overviewHtml ? (
                // WordPress HTML: sanitized in ArticleBody, never rendered raw.
                <ArticleBody html={project.overviewHtml} emptyMessage="" />
              ) : (
                <p className="whitespace-pre-line text-[14px] leading-relaxed text-ink-muted">{project.excerpt}</p>
              )}
            </section>
          )}
          <CheckSection id="features" title="Key features" groups={featureGroups} />
          <EnquiryBand contact={contact} title={project.title} />
        </div>
      ),
    },
    {
      id: "pricing",
      label: "Home Types & Pricing",
      available: hasPricing,
      content: (
        <div className="space-y-6">
          <ProjectDetailsTable project={project} price={price} sizeLabel={sizeLabel} />
          <DepositSchedule plans={project.depositPlans} total={project.depositTotal} />
          <CheckSection
            id="incentives"
            title="Included incentives"
            description="Offered by the developer for this release."
            tone="gold"
            groups={incentiveGroups}
          />
        </div>
      ),
    },
    {
      id: "amenities",
      label: "Amenities",
      available: hasAmenities,
      content: (
        <AmenityCards amenities={project.amenities} highlights={project.communityHighlights} nearby={project.nearbyPlaces} />
      ),
    },
    {
      id: "documents",
      label: "Documents",
      available: hasDocuments || project.buyerInformation.length > 0 || project.purchaseNotes.length > 0,
      content: (
        <div className="space-y-6">
          <PreconDocumentCards
            projectId={project.id}
            documents={project.documents}
            files={project.attachmentsDocuments}
            typePlans={project.homeCollections.flatMap((type) => (type.floorPlan ? [{ name: type.name, plan: type.floorPlan }] : []))}
          />
          <BuyerInfoSection info={project.buyerInformation} notes={project.purchaseNotes} />
        </div>
      ),
    },
    {
      id: "schools",
      label: "Schools",
      available: hasLocation,
      content: (
        <Suspense fallback={<TabSkeleton label="Loading schools" />}>
          <SchoolsPanel latitude={project.latitude ?? 0} longitude={project.longitude ?? 0} />
        </Suspense>
      ),
    },
    {
      id: "community",
      label: "Community",
      available: Boolean(project.city || hasLocation),
      content: (
        <Suspense fallback={<TabSkeleton label="Loading community" />}>
          <CommunityPanel
            city={project.city}
            neighbourhood={project.neighbourhood}
            postalCode={null}
            latitude={project.latitude}
            longitude={project.longitude}
          />
        </Suspense>
      ),
    },
  ];

  return (
    <article className="min-w-0 overflow-x-clip pb-8">
      <JsonLd data={preconJsonLd(project)} />
      <PreconActivityTracker projectId={project.id} />

      <div className="container-page pt-3 sm:pt-4">
        <nav aria-label="Breadcrumb" className="mb-1 sm:mb-2">
          <BackToListingsLink className="inline-flex items-center gap-1.5 text-small text-ink-muted transition-colors hover:text-ink" />
        </nav>
      </div>

      <PropertyTabs
        hero={
          <Gallery
            images={project.images.map((url) => ({ url, category: null, isPreferred: false }))}
            address={project.title}
          />
        }
        lead={
          <header>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[12px] text-ink-muted">Starting from</p>
                <p className="text-[1.75rem] font-semibold leading-tight text-ink sm:text-[2rem]">{price ?? "Price TBA"}</p>
              </div>
              {stage ? (
                <div className="text-left sm:text-right">
                  <p className="text-[12px] text-ink-muted">Sales stage</p>
                  <p className="text-[18px] font-semibold text-navy">{stage}</p>
                  {project.developer ? <p className="text-[12px] text-ink-muted">by {project.developer}</p> : null}
                </div>
              ) : null}
            </div>
            <h1 className="mt-1 text-[15px] font-medium text-ink">{project.title}</h1>
            <p className="text-[13px] text-ink-muted">{address || "Location to be announced"}</p>
            {hasPricing ? <IncentiveHighlight items={allIncentives} /> : null}

            <dl className="mt-4 flex flex-wrap gap-2 sm:gap-3">
              <StatPill label="Bedrooms" value={project.bedroomRange} />
              <StatPill label="Bathrooms" value={project.bathroomRange} />
              <StatPill
                label={unit === "sq ft" ? "Sq Ft" : unit}
                value={project.areaRange ?? (project.area ? Math.round(project.area).toLocaleString("en-CA") : null)}
              />
              <StatPill label="Garage / parking" value={project.garageCount} />
              <StatPill label="Closing" value={project.occupancy} />
              <StatPill label="Ownership" value={project.ownershipType} />
            </dl>

            <div className="mt-4 flex flex-wrap items-center gap-2 sm:gap-3">
              {(homeTypeNames.length ? homeTypeNames : project.propertyTypes).slice(0, 4).map((type) => (
                <span key={type} className="inline-flex items-center gap-2 rounded-xl bg-surface-alt px-3.5 py-2.5 text-[14px] sm:px-4">
                  <span className="font-semibold text-ink">{type}</span>
                </span>
              ))}
              {mapHref ? <ViewOnMapLink href={mapHref} variant="pill" /> : null}
              <Link
                href="/listings?transaction_type=precon"
                className="inline-flex max-w-full items-center gap-2 rounded-xl bg-gold px-3.5 py-2.5 text-[13px] font-bold text-navy hover:bg-gold-deep sm:px-5"
              >
                <span className="sm:hidden">Similar preconstruction</span>
                <span className="hidden sm:inline">Browse Similar Preconstruction</span>
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="shrink-0">
                  <path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" />
                </svg>
              </Link>
            </div>
          </header>
        }
        actions={
          <>
            {mapHref ? <span className="hidden lg:contents">
              <ViewOnMapLink href={mapHref} variant="bar" />
            </span> : null}
            <span className="hidden lg:contents">
              <ShareButton title={project.title} url={absoluteUrl(canonical)} />
            </span>
          </>
        }
        aside={<ListingActionBar projectId={project.id} title={project.title} documents={project.documents} />}
        footnote={
          <p className="mt-10 text-caption text-ink-subtle">
            Preconstruction details, pricing and availability are provided by the developer and are subject to change without notice.
            {project.updatedAt ? <> Last listing updated {formatDate(project.updatedAt)}.</> : null}
          </p>
        }
        tabs={tabs}
      />

      <div className="container-page">
        <Suspense fallback={null}>
          <ProjectAssignments projectId={project.id} projectTitle={project.title} />
        </Suspense>
        <Suspense fallback={null}>
          <SimilarPrecon projectId={project.id} />
        </Suspense>
        <ClosingCta contact={contact} />
      </div>
    </article>
  );
}

/** Opens map search on this project, with its pin's card open. */
function ViewOnMapLink({ href, variant }: { href: string; variant: "bar" | "pill" }) {
  return (
    <Link
      href={href}
      className={
        variant === "bar"
          ? LISTING_ACTION_CLASS
          : "inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[13px] font-semibold text-navy hover:border-navy sm:px-4 lg:hidden"
      }
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M9 4v14M15 6v14" stroke="currentColor" strokeWidth="1.6" />
      </svg>
      View on map
    </Link>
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

function TabSkeleton({ label }: { label: string }) {
  return (
    <div className="space-y-3" role="status" aria-label={label}>
      <Skeleton className="h-7 w-48" />
      <Skeleton className="h-24 w-full" />
    </div>
  );
}
