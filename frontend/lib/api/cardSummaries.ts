import { assignmentTitle, type PublicListing } from "@/lib/api/assignments";
import { mapPropertySummary } from "@/lib/api/mappers";
import type { PreconProject } from "@/lib/api/preconstruction";
import type { BackendPropertySummary } from "@/lib/types/backend";
import type { PropertySummary } from "@/lib/types/domain";

/**
 * Pre-con projects and assignments come from their own endpoints, but every
 * card on the site is a <PropertyCard>. These build the same row the unified
 * listings API returns, so a project or assignment looks identical on the
 * homepage, the "Similar" rails and the Homes search.
 */
const asRow = (row: Record<string, unknown>) => row as unknown as BackendPropertySummary;

export function preconToSummary(project: PreconProject): PropertySummary {
  const areaMin = project.areaMin ?? project.area;
  const areaMax = project.areaMax;
  const isBand =
    areaMin != null && areaMax != null && areaMax > areaMin;
  return mapPropertySummary(
    asRow({
      inventory_kind: "precon",
      id: project.id,
      listing_key: `precon-${project.id}`,
      listing_id: project.publicId,
      slug: project.slug,
      title: project.title,
      developer_name: project.developer,
      sales_stage: project.salesStage,
      unparsed_address: project.address,
      standard_status: "Active",
      list_price: project.price,
      // Cards show the max bed/bath when Studio recorded a range.
      bedrooms_total: project.bedroomsMax ?? project.bedrooms,
      bathrooms_total_integer: project.bathroomsMax ?? project.bathrooms,
      bedrooms_max: project.bedroomsMax,
      bathrooms_max: project.bathroomsMax,
      // Size band → resolveSqft labels "1,500–2,000 sq ft".
      ...(isBand
        ? {
            living_area_minimum: areaMin,
            living_area_maximum: areaMax,
            living_area: areaMin,
          }
        : { building_area_total: project.area }),
      featured_image_url: project.image,
      latitude: project.latitude,
      longitude: project.longitude,
    }),
  );
}

export function assignmentToSummary(listing: PublicListing): PropertySummary {
  // Same shape as precon cards: project (or fallback) as the title, street as
  // the address line. Builder is kept off the card on purpose.
  const street = [listing.addressLine1, listing.addressLine2]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(", ");
  const address = [street, listing.city?.trim()].filter(Boolean).join(", ");
  const title =
    listing.projectName.trim() ||
    address ||
    `Assignment #${listing.id}`;
  return mapPropertySummary(
    asRow({
      inventory_kind: "assignment",
      id: listing.id,
      listing_key: `assignment-${listing.id}`,
      title,
      // The detail page's canonical slug text, so the card link never redirects.
      slug: `${assignmentTitle(listing)} ${listing.city}`,
      project_name: listing.projectName.trim() || null,
      property_type: listing.propertyType || null,
      unparsed_address: address || null,
      city: listing.city || null,
      postal_code: listing.postalCode || null,
      standard_status: "Active",
      list_price: listing.askingPrice,
      bedrooms_total: listing.beds,
      bathrooms_total_integer: listing.baths,
      building_area_total: listing.sqft,
      featured_image_url: listing.photos[0] ?? null,
      latitude: listing.latitude,
      longitude: listing.longitude,
    }),
  );
}
