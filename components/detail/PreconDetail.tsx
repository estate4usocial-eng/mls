import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { ListingActionBar } from "@/components/listing/ListingActionBar";
import { PreconActivityTracker } from "@/components/precon/PreconActivityTracker";
import { PreconSectionNav } from "@/components/precon/PreconSectionNav";
import { BuyerInfoSection } from "@/components/precon/PreconSections";
import {
  AmenityCards,
  CheckSection,
  ClosingCta,
  DepositSchedule,
  EnquiryBand,
  PreconStats,
  ProjectDetailsTable,
  type SiteContact,
} from "@/components/precon/PreconDetailSections";
import { PreconDocumentCards } from "@/components/precon/PreconDocumentCards";
import { SimilarPrecon } from "@/components/precon/SimilarPrecon";
import { PreconLocationMap } from "@/components/precon/PreconLocationMap";
import { ProjectAssignments } from "@/components/assignments/ProjectAssignments";
import { Gallery } from "@/components/property/Gallery";
import { JsonLd } from "@/components/seo/JsonLd";
import { ArticleBody } from "@/components/studio/ArticleBody";
import { Badge } from "@/components/ui/Badge";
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
  const hasMap = project.latitude !== null && project.longitude !== null;
  const sizeLabel = project.areaRange ? `${project.areaRange} ${unit}` : project.area ? formatSqft(project.area) : null;
  const typeFeatures = project.homeCollections.some((type) => type.keyFeatures.length > 0);
  const features = project.interiorFeatures.length > 0 || project.exteriorFeatures.length > 0 || typeFeatures;
  const incentiveGroups = groupByHomeType(project.incentives, project.homeCollections, (type) => type.incentives);
  const featureGroups = [
    { heading: "Interior", items: project.interiorFeatures },
    { heading: "Exterior", items: project.exteriorFeatures },
    ...(typeFeatures ? groupByHomeType([], project.homeCollections, (type) => type.keyFeatures) : []),
  ];
  const amenities = project.amenities.length > 0 || project.communityHighlights.length > 0 || project.nearbyPlaces.length > 0;
  const hasDocuments = Object.values(project.documents).some(Boolean) || project.attachmentsDocuments.length > 0;

  const sections = [
    { id: "about", label: "Description", show: Boolean(project.overviewHtml || project.excerpt) },
    { id: "details", label: "Project details", show: true },
    { id: "deposit", label: "Deposits", show: project.depositPlans.length > 0 },
    { id: "incentives", label: "Incentives", show: incentiveGroups.some((group) => group.items.length > 0) },
    { id: "features", label: "Key features", show: features },
    { id: "amenities", label: "Amenities", show: amenities },
    { id: "location", label: "Location", show: hasMap },
    { id: "documents", label: "Documents", show: hasDocuments },
    { id: "buyer", label: "Buyer info", show: project.buyerInformation.length > 0 || project.purchaseNotes.length > 0 },
  ]
    .filter((section) => section.show)
    .map(({ id, label }) => ({ id, label }));

  return (
    <article className="container-page py-8">
      <JsonLd data={preconJsonLd(project)} />
      <PreconActivityTracker projectId={project.id} />

      <nav aria-label="Breadcrumb" className="mb-5">
        <ol className="flex flex-wrap items-center gap-1.5 text-small text-ink-muted">
          <li>
            <Link href="/" className="hover:text-ink">
              Home
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link href="/listings?transaction_type=precon" className="hover:text-ink">
              Pre-construction
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="max-w-[16rem] truncate text-ink">
            {project.title}
          </li>
        </ol>
      </nav>

      <div className="grid gap-10 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0">
          <Gallery
            images={project.images.map((url) => ({ url, category: null, isPreferred: false }))}
            address={project.title}
          />

          <div className="mt-8">
            <Header project={project} stage={stage} price={price} />
          </div>

          <div className="mt-6">
            <PreconStats
              items={[
                { label: "Bedrooms", value: project.bedroomRange },
                { label: "Bathrooms", value: project.bathroomRange },
                { label: unit === "sq ft" ? "Sq. ft." : unit, value: project.areaRange ?? (project.area ? Math.round(project.area).toLocaleString("en-CA") : null) },
                { label: "Garage / parking", value: project.garageCount },
              ]}
            />
          </div>

          <div className="mt-6">
            <PreconSectionNav sections={sections} />
          </div>

          <div className="mt-6 space-y-6">
            {(project.overviewHtml || project.excerpt) && (
              <SectionCard id="about" title="Project description">
                {project.overviewHtml ? (
                  // WordPress HTML: sanitized in ArticleBody, never rendered raw.
                  <ArticleBody html={project.overviewHtml} emptyMessage="" />
                ) : (
                  <p className="whitespace-pre-line text-body leading-relaxed text-ink-soft">{project.excerpt}</p>
                )}
              </SectionCard>
            )}

            <EnquiryBand contact={contact} title={project.title} />

            <ProjectDetailsTable project={project} price={price} sizeLabel={sizeLabel} />
            <DepositSchedule plans={project.depositPlans} total={project.depositTotal} />
            <CheckSection
              id="incentives"
              title="Included incentives"
              description="Offered by the developer for this release."
              tone="gold"
              groups={incentiveGroups}
            />
            <CheckSection
              id="features"
              title="Key features"
              groups={featureGroups}
            />
            <AmenityCards amenities={project.amenities} highlights={project.communityHighlights} nearby={project.nearbyPlaces} />

            {hasMap && (
              <SectionCard id="location" title="Location" description={project.location ?? undefined}>
                <PreconLocationMap
                  latitude={project.latitude}
                  longitude={project.longitude}
                  address={project.address}
                  label={project.location}
                />
              </SectionCard>
            )}

            <PreconDocumentCards
              projectId={project.id}
              documents={project.documents}
              files={project.attachmentsDocuments}
              typePlans={project.homeCollections.flatMap((type) => (type.floorPlan ? [{ name: type.name, plan: type.floorPlan }] : []))}
            />
            <BuyerInfoSection info={project.buyerInformation} notes={project.purchaseNotes} />
          </div>

          <p className="mt-10 text-caption text-ink-subtle">
            Preconstruction details, pricing and availability are provided by the developer and are subject to change without notice.
            {project.updatedAt ? <> Last listing updated {formatDate(project.updatedAt)}.</> : null}
          </p>
        </div>

        <aside className="lg:sticky lg:top-28 lg:h-fit">
          <ListingActionBar projectId={project.id} title={project.title} documents={project.documents} />
        </aside>
      </div>

      <Suspense fallback={null}>
        <ProjectAssignments projectId={project.id} projectTitle={project.title} />
      </Suspense>
      <Suspense fallback={null}>
        <SimilarPrecon projectId={project.id} />
      </Suspense>

      <ClosingCta contact={contact} />
    </article>
  );
}

function Header({ project, stage, price }: { project: PreconProjectDetail; stage: string | null; price: string | null }) {
  const community = project.neighbourhood;
  const showCommunityInTitle = community && !project.title.toLowerCase().includes(community.toLowerCase());
  const address = [project.address, project.address?.includes(project.city ?? "\u0000") ? null : project.city].filter(Boolean).join(", ") || project.location;
  const meta = [
    { label: "Closing", value: project.occupancy },
    { label: "Community", value: community },
    { label: "Ownership", value: project.ownershipType },
    { label: "Developer", value: project.developer },
  ].filter((item): item is { label: string; value: string } => Boolean(item.value));

  return (
    <header className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          {stage && <Badge tone="positive">{stage}</Badge>}
          {project.propertyTypes.slice(0, 3).map((type) => (
            <Badge key={type} tone="neutral">
              {type}
            </Badge>
          ))}
        </div>
        <h1 className="mt-3 text-h1 text-ink">
          {project.title}
          {showCommunityInTitle ? <span className="text-ink-muted">, {community}</span> : null}
        </h1>
        {address && (
          <p className="mt-1.5 flex items-start gap-1.5 text-small text-ink-muted">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="mt-0.5 shrink-0">
              <path d="M12 21s-7-6.2-7-11.5a7 7 0 1 1 14 0C19 14.8 12 21 12 21Z" stroke="currentColor" strokeWidth="1.6" />
              <circle cx="12" cy="9.5" r="2.5" stroke="currentColor" strokeWidth="1.6" />
            </svg>
            {address}
          </p>
        )}
        {meta.length > 0 && (
          <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-small">
            {meta.map((item) => (
              <div key={item.label} className="flex gap-1.5">
                <dt className="text-ink-muted">{item.label}:</dt>
                <dd className="font-medium text-ink">{item.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>

      <div className="shrink-0 md:text-right">
        <p className="text-caption text-ink-muted">Starting from</p>
        <p className="text-h2 text-ink">{price ?? "TBA"}</p>
      </div>
    </header>
  );
}
