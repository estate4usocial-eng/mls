import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { ListingActionBar } from "@/components/listing/ListingActionBar";
import { PreconActivityTracker } from "@/components/precon/PreconActivityTracker";
import { PreconFacts, type PreconFactGroup } from "@/components/precon/PreconFacts";
import { BuyerInfoSection } from "@/components/precon/PreconSections";
import {
  AmenityCards,
  CheckSection,
  DepositSchedule,
  EnquiryBand,
  HomeTypesTable,
  IncentiveHighlight,
  type SiteContact,
} from "@/components/precon/PreconDetailSections";
import { PreconDocumentCards } from "@/components/precon/PreconDocumentCards";
import { BackToListingsLink } from "@/components/property/BackToListingsLink";
import { Gallery } from "@/components/property/Gallery";
import { ShareButton } from "@/components/property/ListingShareActions";
import { absoluteUrl, JsonLd } from "@/components/seo/JsonLd";
import { ArticleBody } from "@/components/studio/ArticleBody";
import { SectionCard } from "@/components/ui/SectionCard";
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

  // One page, no tabs: every block below shows only what the Studio form has
  // for this project and is dropped when that part of the form is empty.
  const stage = salesStageLabel(project.salesStage);
  const price = project.priceDisplay ?? (project.price ? formatPrice(project.price) : null);
  const unit = project.areaUnit;
  const types = project.homeCollections;
  const sizeLabel = project.areaRange ? `${project.areaRange} ${unit}` : project.area ? formatSqft(project.area) : null;
  const incentiveGroups = groupByHomeType(project.incentives, types, (type) => type.incentives);
  const featureGroups = [
    { heading: "Interior", items: project.interiorFeatures },
    { heading: "Exterior", items: project.exteriorFeatures },
    ...(types.some((type) => type.keyFeatures.length > 0) ? groupByHomeType([], types, (type) => type.keyFeatures) : []),
  ];
  const address =
    [project.address, project.address?.includes(project.city ?? "\u0000") ? null : project.city].filter(Boolean).join(", ") ||
    project.location;
  const hasDocuments = Object.values(project.documents).some(Boolean) || project.attachmentsDocuments.length > 0;
  const mapHref = preconMapHref(project);
  const allIncentives = [...project.incentives, ...types.flatMap((type) => type.incentives)];

  // Project-wide facts. With home types, per-type values are in the home types table.
  const facts: PreconFactGroup[] = [
    {
      title: "Project",
      facts: [
        { label: "Developer", value: project.developer },
        { label: "Sales stage", value: stage },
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
        { label: "Signing amount", value: project.signingAmount },
        { label: "Total deposit", value: project.depositTotal },
        { label: "Maintenance fees", value: project.maintenanceFees },
      ],
    },
    {
      title: "Homes",
      facts: types.length
        ? []
        : [
            { label: "Bedrooms", value: project.bedroomRange },
            { label: "Bathrooms", value: project.bathroomRange },
            { label: "Size", value: sizeLabel },
            { label: "Lot size", value: project.lotSize ? project.lotSize.toLocaleString("en-CA") : null },
            { label: "Garage / parking", value: project.garageCount },
            { label: "Storeys", value: project.stories },
            { label: "Basement", value: project.basement },
          ],
    },
  ];

  return (
    <article className="min-w-0 overflow-x-clip pb-12">
      <JsonLd data={preconJsonLd(project)} />
      <PreconActivityTracker projectId={project.id} />

      <div className="container-page min-w-0 pt-3 sm:pt-4">
        <nav aria-label="Breadcrumb" className="mb-3 sm:mb-4">
          <BackToListingsLink className="inline-flex items-center gap-1.5 text-small text-ink-muted transition-colors hover:text-ink" />
        </nav>

        {project.images.length ? (
          <div className="mb-6 min-w-0 sm:mb-8">
            <Gallery images={project.images.map((url) => ({ url, category: null, isPreferred: false }))} address={project.title} />
          </div>
        ) : null}

        <div className="grid min-w-0 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0">
            <header>
              <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                <div className="min-w-0">
                  {stage ? (
                    <span className="mb-2 inline-flex rounded-full bg-navy/10 px-2.5 py-1 text-[12px] font-semibold text-navy">{stage}</span>
                  ) : null}
                  <h1 className="text-[1.5rem] font-semibold leading-tight text-ink sm:text-[1.875rem]">{project.title}</h1>
                  {address ? <p className="mt-1 text-[14px] text-ink-muted">{address}</p> : null}
                  {project.developer ? <p className="mt-0.5 text-[13px] text-ink-muted">by {project.developer}</p> : null}
                </div>
                {price ? (
                  <div className="sm:text-right">
                    <p className="text-[12px] text-ink-muted">Starting from</p>
                    <p className="text-[1.5rem] font-semibold leading-tight text-ink sm:text-[1.75rem]">{price}</p>
                  </div>
                ) : null}
              </div>

              <dl className="mt-5 flex flex-wrap gap-2 sm:gap-3">
                <StatPill label="Bedrooms" value={project.bedroomRange} />
                <StatPill label="Bathrooms" value={project.bathroomRange} />
                <StatPill
                  label={unit === "sq ft" ? "Sq Ft" : unit}
                  value={project.areaRange ?? (project.area ? Math.round(project.area).toLocaleString("en-CA") : null)}
                />
                <StatPill label="Closing" value={project.occupancy} />
                <StatPill label={project.propertyTypes.length > 1 ? "Types" : "Type"} value={project.propertyTypes.join(" · ") || null} />
              </dl>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                {mapHref ? (
                  <Link
                    href={mapHref}
                    className="inline-flex h-9 items-center gap-1.5 rounded-control bg-navy px-3.5 text-caption font-semibold text-white transition-colors hover:bg-navy-deep"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                      <path d="M9 4v14M15 6v14" stroke="currentColor" strokeWidth="1.6" />
                    </svg>
                    View on map
                  </Link>
                ) : null}
                <ShareButton title={project.title} url={absoluteUrl(canonical)} />
              </div>

              <IncentiveHighlight items={allIncentives} />
            </header>

            <div className="mt-8 space-y-6">
              {project.overviewHtml || project.excerpt ? (
                <SectionCard id="about" title="About the project">
                  {project.overviewHtml ? (
                    // WordPress HTML: sanitized in ArticleBody, never rendered raw.
                    <ArticleBody html={project.overviewHtml} emptyMessage="" />
                  ) : (
                    <p className="whitespace-pre-line text-[14px] leading-relaxed text-ink-muted">{project.excerpt}</p>
                  )}
                </SectionCard>
              ) : null}
              <HomeTypesTable types={types} areaUnit={unit} />
              <PreconFacts groups={facts} />
              <DepositSchedule plans={project.depositPlans} total={project.depositTotal} />
              <CheckSection id="incentives" title="Incentives" tone="gold" groups={incentiveGroups} />
              <CheckSection id="features" title="Key features" groups={featureGroups} />
              <AmenityCards amenities={project.amenities} highlights={project.communityHighlights} nearby={project.nearbyPlaces} />
              <PreconDocumentCards
                projectId={project.id}
                documents={project.documents}
                files={project.attachmentsDocuments}
                typePlans={types.flatMap((type) => (type.floorPlan ? [{ name: type.name, plan: type.floorPlan }] : []))}
              />
              <BuyerInfoSection info={project.buyerInformation} notes={project.purchaseNotes} />
              <EnquiryBand contact={contact} title={project.title} hasDocuments={hasDocuments} />
            </div>

            <p className="mt-8 text-caption text-ink-subtle">
              Preconstruction details, pricing and availability are provided by the developer and are subject to change without notice.
              {project.updatedAt ? <> Last updated {formatDate(project.updatedAt)}.</> : null}
            </p>
          </div>

          <aside className="lg:sticky lg:top-28 lg:h-fit">
            <ListingActionBar projectId={project.id} title={project.title} documents={project.documents} />
          </aside>
        </div>
      </div>
    </article>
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
