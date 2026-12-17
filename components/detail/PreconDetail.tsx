import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { ProjectAssignments } from "@/components/assignments/ProjectAssignments";
import { ListingActionBar } from "@/components/listing/ListingActionBar";
import { PreconActivityTracker } from "@/components/precon/PreconActivityTracker";
import { PreconFacts, type PreconFactGroup } from "@/components/precon/PreconFacts";
import { BuyerInfoSection } from "@/components/precon/PreconSections";
import {
  AmenityCards,
  CheckSection,
  ClosingCta,
  DepositSchedule,
  HomeTypesTable,
  IncentiveHighlight,
} from "@/components/precon/PreconDetailSections";
import { PreconDocumentCards } from "@/components/precon/PreconDocumentCards";
import { SimilarPrecon } from "@/components/precon/SimilarPrecon";
import { BackToListingsLink } from "@/components/property/BackToListingsLink";
import { CommunityPanel } from "@/components/property/CommunityPanel";
import { Gallery } from "@/components/property/Gallery";
import { ShareButton } from "@/components/property/ListingShareActions";
import { PropertyTabs, type PropertyTab } from "@/components/property/PropertyTabs";
import { SchoolsPanel } from "@/components/property/SchoolsPanel";
import { ViewOnMapLink } from "@/components/property/ViewOnMapLink";
import { absoluteUrl, JsonLd } from "@/components/seo/JsonLd";
import { ArticleBody } from "@/components/studio/ArticleBody";
import { ApiError } from "@/lib/api/client";
import {
  getPreconProject,
  salesStageLabel,
  type PreconProjectDetail,
} from "@/lib/api/preconstruction";
import { preconMapHref } from "@/lib/map/mapLink";
import { groupByHomeType, type HomeCollection } from "@/lib/precon/parse";
import {
  parsePreconSegment,
  preconCanonical,
  preconDescription,
  preconJsonLd,
} from "@/lib/precon/seo";
import { formatDate, formatPrice } from "@/lib/utils/format";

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

/**
 * Laid out like a for-sale / for-rent listing (gallery, price header, sticky
 * tabs, contact card beside them) with the pre-con form's fields. A tab or
 * section the form left empty is hidden, never filled with placeholders.
 */
export async function PreconDetail({ segment }: { segment: string }) {
  const project = await load(segment);
  if (!project) notFound();

  // `/property/precon-{id}-{slug}` is canonical; the bare id (old links) or a
  // stale slug 308s to it so ranking signals collect on one URL.
  const canonical = preconCanonical(project);
  if (`/property/precon-${segment}` !== canonical) permanentRedirect(canonical);

  const stage = salesStageLabel(project.salesStage);
  const price = project.priceDisplay ?? (project.price ? formatPrice(project.price) : null);
  const unit = project.areaUnit;
  const types = project.homeCollections;
  const hasLocation = project.latitude !== null && project.longitude !== null;
  const incentiveGroups = groupByHomeType(project.incentives, types, (type) => type.incentives);
  // Project-wide “All key features” + per-type lists; empty groups are dropped
  // so the Key features block is omitted when nothing was filled in.
  const featureGroups = [
    { heading: "Interior", items: project.interiorFeatures },
    { heading: "Exterior", items: project.exteriorFeatures },
    ...groupByHomeType(project.keyFeatures, types, (type) => type.keyFeatures),
  ];
  const homeTypeNames = types.map((type) => type.name).filter(Boolean);
  const address =
    [project.address, project.address?.includes(project.city ?? "\u0000") ? null : project.city].filter(Boolean).join(", ") ||
    project.location;
  const hasDocuments =
    project.documentEntries.length > 0 ||
    Object.values(project.documents).some(Boolean) ||
    project.attachmentsDocuments.length > 0;
  // The form's "Last updated" date, else the last save.
  const lastUpdated = project.lastUpdated ?? project.updatedAt;
  const allIncentives = [...project.incentives, ...types.flatMap((type) => type.incentives)];
  const lotSizeText = project.lotSizeText ?? (project.lotSize ? project.lotSize.toLocaleString("en-CA") : null);
  // Without home-type cards, Studio's project-wide details (section 03) fill
  // the same table: one column per listed home type, all sharing the specs.
  const tableTypes = types.length
    ? types
    : projectWideHomeTypes(project.propertyTypes, {
        startingPrice: project.priceDisplay ?? (project.price ? String(project.price) : null),
        bedrooms: project.bedroomRange,
        bathrooms: project.bathroomRange,
        area: project.areaRange ?? (project.area ? String(project.area) : null),
        lotSize: lotSizeText,
        garage: project.garageCount,
        stories: project.stories,
        basement: project.basement,
        maintenanceFee: project.maintenanceFees,
        signingAmount: project.signingAmount,
      });
  const hasHomeTypes = tableTypes.length > 0 || project.depositPlans.length > 0;
  const hasIncentives = incentiveGroups.some((group) => group.items.length > 0);
  const hasAmenities =
    project.amenities.length > 0 || project.communityHighlights.length > 0 || project.nearbyPlaces.length > 0;
  const mapHref = preconMapHref(project);

  // Project-wide facts. Ownership / closing / sales stage sit in the header
  // pills (assignment-style); per-type specs live in the home types table.
  const facts: PreconFactGroup[] = [
    {
      title: "Project",
      facts: [
        { label: "Listing ID", value: project.publicId },
        { label: "Developer", value: project.developer },
        { label: "Style", value: project.propertyStyle },
        { label: "Last updated", value: project.lastUpdated ? formatDate(project.lastUpdated) : null },
      ],
    },
    {
      title: "Location",
      facts: [
        { label: "Address", value: project.address },
        { label: "Community", value: project.neighbourhood },
        { label: "City", value: project.city },
        { label: "Province", value: project.province },
        { label: "Postal code", value: project.postalCode },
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
    // Per-home specs (beds, size, lot, storeys…) live in the Home types tab's table.
  ];

  const tabs: PropertyTab[] = [
    {
      id: "overview",
      label: "Overview",
      content: (
        <div className="space-y-8">
          {project.overviewHtml || project.excerpt ? (
            <section>
              <h2 className="mb-3 text-[18px] font-semibold text-ink">About the project</h2>
              {project.overviewHtml ? (
                // WordPress HTML: sanitized in ArticleBody, never rendered raw.
                <ArticleBody html={project.overviewHtml} emptyMessage="" />
              ) : (
                <p className="whitespace-pre-line text-[14px] leading-relaxed text-ink-muted">{project.excerpt}</p>
              )}
            </section>
          ) : null}
          <PreconFacts groups={facts} />
          <CheckSection id="features" title="Key features" groups={featureGroups} />
          {hasAmenities ? (
            <AmenityCards
              amenities={project.amenities}
              highlights={project.communityHighlights}
              nearby={project.nearbyPlaces}
            />
          ) : null}
        </div>
      ),
    },
    {
      id: "home-types",
      label: "Home types",
      available: hasHomeTypes,
      content: (
        <div className="space-y-6">
          <HomeTypesTable types={tableTypes} areaUnit={unit} />
          <DepositSchedule plans={project.depositPlans} total={project.depositTotal} />
        </div>
      ),
    },
    {
      id: "incentives",
      label: "Incentives",
      available: hasIncentives,
      content: <CheckSection id="incentive-list" title="Incentives" tone="gold" groups={incentiveGroups} />,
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
            typePlans={types.flatMap((type) => (type.floorPlan ? [{ name: type.name, plan: type.floorPlan }] : []))}
            entries={project.documentEntries}
            homeTypes={homeTypeNames}
          />
          <BuyerInfoSection info={project.buyerInformation} notes={project.purchaseNotes} />
        </div>
      ),
    },
    {
      id: "schools",
      label: "Schools",
      available: hasLocation,
      content: <SchoolsPanel latitude={project.latitude ?? 0} longitude={project.longitude ?? 0} />,
    },
    {
      id: "community",
      label: "Community",
      available: Boolean(project.city || hasLocation),
      content: (
        <CommunityPanel
          city={project.city}
          neighbourhood={project.neighbourhood}
          postalCode={project.postalCode}
          address={project.address}
          latitude={project.latitude}
          longitude={project.longitude}
        />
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
          project.images.length ? (
            <Gallery images={project.images.map((url) => ({ url, category: null, isPreferred: false }))} address={project.title} />
          ) : undefined
        }
        lead={
          <header>
            <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
              <div className="min-w-0">
                <h1 className="text-[1.5rem] font-semibold leading-tight text-ink sm:text-[1.75rem]">{project.title}</h1>
                <p className="mt-1 text-[14px] text-ink-muted">{address || "Location to be announced"}</p>
                <ul className="mt-3 flex flex-wrap gap-2" aria-label="Project">
                  {stage ? <HeaderPill strong>{stage}</HeaderPill> : null}
                  {project.ownershipType ? <HeaderPill>{project.ownershipType}</HeaderPill> : null}
                  {project.occupancy ? <HeaderPill>Closing {project.occupancy}</HeaderPill> : null}
                </ul>
              </div>
              <div className="sm:text-right">
                <p className="text-[12px] text-ink-muted">Starting from</p>
                <p className="text-[1.75rem] font-semibold leading-tight text-ink sm:text-[2rem]">{price ?? "Price TBA"}</p>
              </div>
            </div>
            {hasIncentives ? <IncentiveHighlight items={allIncentives} href="#incentives" /> : null}

            <dl className="mt-4 flex flex-wrap gap-2 sm:gap-3">
              <StatPill label="Bedrooms" value={project.bedroomRange} />
              <StatPill label="Bathrooms" value={project.bathroomRange} />
              <StatPill
                label={unit === "sq ft" ? "Sq Ft" : unit}
                value={project.areaRange ?? (project.area ? Math.round(project.area).toLocaleString("en-CA") : null)}
              />
              <StatPill label="Garage" value={project.garageCount} />
            </dl>

            <div className="mt-4 flex flex-wrap items-center gap-2 sm:gap-3">
              <Link
                href="/listings?transaction_type=precon"
                className="inline-flex max-w-full items-center gap-2 rounded-xl bg-gold px-3.5 py-2.5 text-[13px] font-bold text-navy hover:bg-gold-deep sm:px-5"
              >
                <span className="sm:hidden">Similar preconstruction</span>
                <span className="hidden sm:inline">Browse Similar Preconstruction</span>
                <Arrow />
              </Link>
            </div>
          </header>
        }
        actions={
          <>
            {mapHref ? <ViewOnMapLink href={mapHref} /> : null}
            <ShareButton title={project.title} url={absoluteUrl(canonical)} />
          </>
        }
        aside={<ListingActionBar projectId={project.id} title={project.title} documents={project.documents} />}
        footnote={
          <p className="mt-10 text-caption text-ink-subtle">
            Preconstruction details, pricing and availability are provided by the developer and are subject to change without notice.
            {lastUpdated ? <> Last updated {formatDate(lastUpdated)}.</> : null}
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
        <ClosingCta />
      </div>
    </article>
  );
}

function Arrow() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" />
    </svg>
  );
}

function HeaderPill({ children, strong = false }: { children: ReactNode; strong?: boolean }) {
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

type SharedSpecs = Pick<
  HomeCollection,
  "startingPrice" | "bedrooms" | "bathrooms" | "area" | "lotSize" | "garage" | "stories" | "basement" | "maintenanceFee" | "signingAmount"
>;

/**
 * Home-type columns for a project entered without home-type cards: each name
 * from "Home types" (or one "All homes" column) carries the project-wide
 * specs. Empty when nothing was filled in, so the tab stays hidden.
 */
function projectWideHomeTypes(names: string[], specs: SharedSpecs): HomeCollection[] {
  const hasSpecs = Object.values(specs).some((value) => value?.trim());
  if (!hasSpecs && names.length === 0) return [];
  return (names.length ? names : ["All homes"]).map((name) => ({
    name,
    homeType: null,
    priceNotes: null,
    closing: null,
    ownership: null,
    parking: null,
    locker: null,
    notes: null,
    incentives: [],
    keyFeatures: [],
    floorPlan: null,
    ...specs,
  }));
}
