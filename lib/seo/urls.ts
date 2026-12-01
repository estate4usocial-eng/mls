/**
 * Canonical public paths, shared by pages, the sitemap and structured data.
 *
 * One builder per entity so the URL a crawler finds in the sitemap is exactly
 * the URL the page declares as canonical — a mismatch splits ranking signals
 * between two addresses for the same content.
 */

import type { InventoryKind, PropertySummary } from "@/lib/types/domain";

/** Lowercase, ASCII a-z0-9 words joined by single hyphens. */
export function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

/**
 * `/preconstruction/{id}-{slug}`. The detail route resolves by the leading id;
 * the slug is for readers and search engines. Accepts either a backend slug or
 * a title (slugified here), and falls back to the bare id when neither yields
 * anything.
 */
export function preconPath(id: number | string, slugOrTitle?: string | null): string {
  const slug = slugOrTitle ? slugify(slugOrTitle) : "";
  return `/preconstruction/${id}${slug ? `-${slug}` : ""}`;
}

export function propertyPath(listingKey: string): string {
  return `/property/${encodeURIComponent(listingKey)}`;
}

export function assignmentDetailPath(id: number | string): string {
  return `/assignments/${encodeURIComponent(String(id))}`;
}

/**
 * Detail href for a unified listings card. Uses inventory_kind (or
 * transaction-shaped fields) so precon/assignment never open `/property/…`.
 */
export function propertySummaryHref(
  property: Pick<
    PropertySummary,
    | "id"
    | "entityId"
    | "inventoryKind"
    | "slug"
    | "title"
    | "projectName"
    | "address"
  >,
): string {
  const kind: InventoryKind = property.inventoryKind ?? "mls";
  if (kind === "precon") {
    const id = property.entityId ?? property.id.replace(/^precon-/i, "");
    return preconPath(id, property.slug || property.title || property.address);
  }
  if (kind === "assignment") {
    const id = property.entityId ?? property.id.replace(/^assignment-/i, "");
    return assignmentDetailPath(id);
  }
  return propertyPath(property.id);
}

/**
 * Href for a row from `market/recent-sales/`.
 *
 * That endpoint returns MLS® numbers as `listing_key`, but
 * `GET /properties/{listing_key}/` expects a PropertyKey from the catalogue —
 * those recent-sales ids 404 on `/property/[listingKey]`. Link to a sold
 * listings search scoped by area / street instead.
 */
export function recentSalePath(sale: { address?: string | null; city?: string | null }): string {
  const params = new URLSearchParams({ transaction_type: "sold" });
  const city = sale.city?.trim();
  if (city) params.set("city", city);
  const street = sale.address?.split(",")[0]?.trim();
  if (street) {
    // Drop the civic number so street-level sold matches still resolve.
    const loosened = street.replace(/^\d+[A-Za-z]?\s+/, "").trim();
    params.set("search", loosened || street);
  }
  if (![...params.keys()].some((key) => key !== "transaction_type")) {
    return "/recently-sold";
  }
  return `/listings?${params}`;
}

/** Brokerage-managed estate listing (not an MLS® feed property). */
export function estateListingPath(id: number | string): string {
  return `/estate-listing/${id}`;
}

export function blogPath(slug: string): string {
  return `/blog/${encodeURIComponent(slug)}`;
}
