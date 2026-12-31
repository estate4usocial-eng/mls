/**
 * Canonical public paths, shared by pages, the sitemap and structured data.
 *
 * One builder per entity so the URL a crawler finds in the sitemap is exactly
 * the URL the page declares as canonical — a mismatch splits ranking signals
 * between two addresses for the same content.
 */

import { parsePublicId } from "@/lib/precon/publicId";
import { decodeListingCode, encodeListingKey } from "@/lib/seo/listingCode";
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
 * Every listing kind opens under /property/: MLS by its listing key (or
 * `{address}-{code}`, see ADDRESS_LINKS), pre-con as
 * `precon-{id}-{slug}`, assignments as `assignment-{id}-{slug}`. The detail
 * route resolves by the prefix and leading id; the slug is for readers and
 * search engines. Old /preconstruction/{id} and /assignments/{id} URLs 308
 * here (next.config.ts).
 */
export const PRECON_KEY_PREFIX = "precon-";
export const ASSIGNMENT_KEY_PREFIX = "assignment-";

function keyedPath(prefix: string, id: number | string, slugOrTitle?: string | null): string {
  const slug = slugOrTitle ? slugify(slugOrTitle) : "";
  return `/property/${prefix}${id}${slug ? `-${slug}` : ""}`;
}

export function preconPath(id: number | string, slugOrTitle?: string | null): string {
  return keyedPath(PRECON_KEY_PREFIX, id, slugOrTitle);
}

export function assignmentKeyPath(id: number | string, slugOrTitle?: string | null): string {
  return keyedPath(ASSIGNMENT_KEY_PREFIX, id, slugOrTitle);
}

/** Which detail a /property/{key} segment is, and the part after its prefix. */
export function detailKind(key: string): {
  kind: "mls" | "precon" | "assignment";
  segment: string;
} {
  let value = key;
  try {
    value = decodeURIComponent(key);
  } catch {
    // Malformed escape: treat as-is.
  }
  // Display ids (HA142 / HAA145) open the listing; the bare id 308s to the slug.
  const code = parsePublicId(value);
  if (code) return { kind: code.kind, segment: String(code.id) };
  const lower = value.toLowerCase();
  if (lower.startsWith(PRECON_KEY_PREFIX)) {
    return { kind: "precon", segment: value.slice(PRECON_KEY_PREFIX.length) };
  }
  if (lower.startsWith(ASSIGNMENT_KEY_PREFIX)) {
    return { kind: "assignment", segment: value.slice(ASSIGNMENT_KEY_PREFIX.length) };
  }
  const dash = value.lastIndexOf("-");
  const listingKey = dash > 0 ? decodeListingCode(lower.slice(dash + 1)) : null;
  return { kind: "mls", segment: listingKey ?? value };
}

/** "84 Dorset Dr, Brampton, ON L6T 2Y9" + "Brampton" → "84-dorset-dr-brampton". */
function addressSlug(address: string, city?: string | null): string {
  const street = address
    .replace(/[A-Z]\d[A-Z]\s?\d[A-Z]\d/gi, " ")
    .replace(/,\s*(canada)\s*$/i, "")
    .replace(/,\s*(on|ontario)\b[\s,]*$/i, "");
  // "Toronto C01" and "Toronto (Annex)" are both Toronto to a reader.
  const town = slugify((city ?? "").replace(/\(.*\)/, "").replace(/\s+[CEWN]\d{2}\s*$/i, ""));
  const slug = slugify(street);
  if (!town || `-${slug}-`.includes(`-${town}-`)) return slug;
  return slug ? `${slug}-${town}` : "";
}

/**
 * Whether MLS links read as the address instead of the listing key. Off for
 * now. Address URLs open either way, because some were shared while it was on.
 */
const ADDRESS_LINKS: boolean = false;

/** An MLS listing's page. Pass the address wherever it is known (see ADDRESS_LINKS). */
export function propertyPath(
  listingKey: string,
  address?: string | null,
  city?: string | null,
): string {
  return ADDRESS_LINKS ? addressPath(listingKey, address, city) : `/property/${encodeURIComponent(listingKey)}`;
}

/** The address form of a listing's page; the bare key when there is no usable address. */
export function addressPath(
  listingKey: string,
  address?: string | null,
  city?: string | null,
): string {
  const bare = `/property/${encodeURIComponent(listingKey)}`;
  const text = address?.trim();
  if (!text || text === listingKey || /not (disclosed|available)|undisclosed/i.test(text)) return bare;
  const code = encodeListingKey(listingKey);
  const slug = addressSlug(text, city);
  if (!code || !slug || slug.startsWith(PRECON_KEY_PREFIX) || slug.startsWith(ASSIGNMENT_KEY_PREFIX)) return bare;
  return `/property/${slug}-${code}`;
}

export function assignmentDetailPath(id: number | string, slugOrTitle?: string | null): string {
  return assignmentKeyPath(id, slugOrTitle);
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
    | "community"
  >,
): string {
  const kind: InventoryKind = property.inventoryKind ?? "mls";
  if (kind === "precon") {
    const id = property.entityId ?? property.id.replace(/^precon-/i, "");
    return preconPath(id, property.slug || property.title || property.address);
  }
  if (kind === "assignment") {
    const id = property.entityId ?? property.id.replace(/^assignment-/i, "");
    // Match the page's canonical "{title} {city}" slug exactly, or every card
    // click 308s and the detail page loads twice.
    const name = property.title || property.projectName || property.address;
    return assignmentDetailPath(
      id,
      property.slug || [name, property.community].filter(Boolean).join(" "),
    );
  }
  return propertyPath(property.id, property.address, property.community);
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

export function blogPath(slug: string): string {
  return `/blog/${encodeURIComponent(slug)}`;
}
