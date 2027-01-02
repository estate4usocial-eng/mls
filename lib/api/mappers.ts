/**
 * Translation layer: mls-v2 RESO payloads → HomeAtlas UI domain objects.
 *
 * All backend-shape knowledge lives here. Components never read RESO field
 * names directly, so a backend change is a one-file fix.
 *
 * Documented in docs/02-MAPPING.md. Where the backend cannot supply a field the
 * mapper returns null and the UI shows an unavailable state — it never guesses.
 */

import { realtorListingUrl } from "@/lib/legal/notices";
import type {
  BackendMedia,
  BackendPropertyDetail,
  BackendPropertySummary,
  BackendPropertyTypeFacet,
  BackendRoom,
  BackendUserProfile,
  BackendWashroom,
  BackendWashroomInfo,
} from "@/lib/types/backend";
import { salesStageLabel, type PreconSalesStage } from "@/lib/api/preconstruction";
import { legacyPermissions } from "@/lib/auth/permissions";
import { propertyTypeName } from "@/lib/search/homeTypeValue";
import { assignmentPublicId, preconPublicId } from "@/lib/precon/publicId";
import {
  UI_PROPERTY_TYPES,
  type AuthUser,
  type InventoryKind,
  type PropertyBadge,
  type PropertyDetail,
  type PropertyFact,
  type PropertyImage,
  type PropertyStatus,
  type PropertySummary,
  type PropertyTypeFacet,
  type PropertyWashroom,
  type PropertyWashroomInfo,
  type UiPropertyType,
} from "@/lib/types/domain";
import {
  EMPTY,
  LISTING_TIME_ZONE,
  daysSince,
  splitFeatures,
  titleCase,
  toNumber,
  formatLeasePrice,
  formatNumber,
  formatOpenHouse,
  formatPrice,
} from "@/lib/utils/format";

/** Shown when the seller does not allow the address online. */
export const ADDRESS_NOT_DISCLOSED = "Address not disclosed";

/* -------------------------------------------------------------------------- */
/* Property type normalization                                                */
/* -------------------------------------------------------------------------- */

/**
 * RESO `property_sub_type` is free text from the DDF feed ("Single Family",
 * "Att/Row/Townhouse", "Condo Apartment", …). The reference UI filters on six
 * canonical types, so we map onto those where possible and otherwise pass the
 * raw label through rather than dropping the listing from view.
 */
const TYPE_PATTERNS: Array<{ test: RegExp; type: UiPropertyType }> = [
  { test: /semi[-\s]?detached/i, type: "Semi-Detached" },
  { test: /town\s?(house|home)|att\/row|row\s?house|freehold town/i, type: "Townhome" },
  { test: /condo|apartment|co-?op|loft/i, type: "Condo" },
  { test: /detached|single\s?family|house/i, type: "Detached" },
  { test: /lease|rental|rent/i, type: "Rental" },
];

export function normalizePropertyType(raw: string | null | undefined): {
  label: string | null;
  uiType: UiPropertyType | null;
} {
  if (!raw || !raw.trim()) return { label: null, uiType: null };
  const value = raw.trim();
  for (const { test, type } of TYPE_PATTERNS) {
    if (test.test(value)) return { label: type, uiType: type };
  }
  return { label: titleCase(value), uiType: null };
}

const CLASSIFIED_TYPES: Record<string, UiPropertyType> = {
  detached: "Detached",
  semi: "Semi-Detached",
  townhouse: "Townhome",
  condo: "Condo",
};

/**
 * Home type from `structure_type` (+ attached flag) when the feed has it, else
 * from `property_sub_type`. Needed because the sub-type is "Single Family" for
 * condos and houses alike, which labelled every apartment "Detached".
 */
export function resolvePropertyType(
  subType: string | null | undefined,
  structureType: string | null | undefined,
  attached: boolean | null | undefined,
  homeType?: string | null,
): { label: string | null; uiType: UiPropertyType | null } {
  // DDF lists can arrive joined ("House, Row / Townhouse"); the first wins.
  const raw = (structureType ?? "").split(",")[0]?.trim() ?? "";
  const structure = raw.toLowerCase();
  // "Single Family" with no clear structure says nothing: show the type the
  // backend worked out, which is also what the home type filter matches.
  if (/single\s?family/i.test(subType ?? "") && ["", "other", "house"].includes(structure)) {
    const known = CLASSIFIED_TYPES[homeType ?? ""];
    if (known) return { label: known, uiType: known };
    if (homeType === "other") return { label: "Other", uiType: null };
  }
  if (structure.includes("apartment")) return { label: "Condo", uiType: "Condo" };
  if (structure.startsWith("row") || structure.includes("townhouse")) {
    return { label: "Townhome", uiType: "Townhome" };
  }
  if (structure === "house") {
    return attached ? { label: "Semi-Detached", uiType: "Semi-Detached" } : { label: "Detached", uiType: "Detached" };
  }
  // A specific structure (Duplex, Triplex, Mobile Home, ...) beats DDF's
  // generic "Single Family" sub-type, which would otherwise read "Detached".
  const sub = normalizePropertyType(subType);
  if (raw && (!subType || /single\s?family/i.test(subType))) {
    return { label: titleCase(raw), uiType: null };
  }
  return sub;
}

/** Maps a UI type back to a regex for client-side filtering (see API_GAPS G1). */
export function matchesUiType(raw: string | null | undefined, uiType: string): boolean {
  const { label } = normalizePropertyType(raw);
  return (label ?? "").toLowerCase() === uiType.toLowerCase();
}

/* -------------------------------------------------------------------------- */
/* Status                                                                      */
/* -------------------------------------------------------------------------- */

export function normalizeStatus(raw: string | null | undefined): PropertyStatus {
  const value = (raw ?? "").trim().toLowerCase();
  if (!value) return "other";
  if (value === "active" || value.startsWith("active")) return "active";
  if (value === "sold" || value === "closed") return "sold";
  if (value === "leased" || value === "rented") return "leased";
  // Terminated / Expired / Withdrawn / Cancelled — never show as For Sale.
  return "other";
}

/** Sold or leased: the record is the board's, no longer CREA's. */
function isClosed(raw: string | null | undefined): boolean {
  const status = normalizeStatus(raw);
  return status === "sold" || status === "leased";
}

/**
 * TRREB's own statuses for a listing still on the market, as the board shows
 * them (New, PC, Ext, DFT, SC, SCE, LC, LCE). Anything else the feed sends
 * ("not", "Expired" on a stale row) is not shown.
 */
const BOARD_STATUS_LABELS: Readonly<Record<string, string>> = {
  new: "New",
  "price change": "Price Change",
  extension: "Extension",
  "deal fell through": "Deal Fell Through",
  "sold conditional": "Sold Conditional",
  "sold conditional escape": "Sold Conditional (Escape Clause)",
  "leased conditional": "Leased Conditional",
  "leased conditional escape": "Leased Conditional (Escape Clause)",
};

/** Conditional deals: the home is no longer plainly for sale, so the board status stands alone. */
const CONDITIONAL_STATUSES = new Set([
  "sold conditional",
  "sold conditional escape",
  "leased conditional",
  "leased conditional escape",
]);

/** The board status to show, or null when there is none worth showing. */
export function boardStatusLabel(raw: string | null | undefined): string | null {
  return BOARD_STATUS_LABELS[(raw ?? "").trim().toLowerCase()] ?? null;
}

/**
 * Rentals read "For Rent" / "Leased", never "For Sale" / "Sold". An on-market
 * TRREB listing adds the board's status: "For Sale · Price Change", or
 * "Sold Conditional" alone for a conditional deal.
 */
export function statusLabel(status: PropertyStatus, isLease = false, boardStatus?: string | null): string {
  switch (status) {
    case "active": {
      const base = isLease ? "For Rent" : "For Sale";
      const board = boardStatusLabel(boardStatus);
      if (!board) return base;
      return CONDITIONAL_STATUSES.has((boardStatus ?? "").trim().toLowerCase()) ? board : `${base} · ${board}`;
    }
    case "sold":
      return isLease ? "Leased" : "Sold";
    case "leased":
      return "Leased";
    default:
      return "Off Market";
  }
}

/** Smaller than any home: the figure is in another unit. */
const MIN_HOME_SQFT = 100;

/**
 * Exact sqft, else the DDF/TRREB min/max band, else a number mentioned in
 * remarks ("560 Sqft"). Returns null rather than inventing a value.
 *
 * The backend copies the band floor into `living_area` (valuation sizes on
 * it), so living_area === living_area_minimum with a larger maximum is a
 * band, not a measurement: it is labelled "1,500–2,000 sq ft" and flagged
 * `isRange` so nothing computes a price per sq ft from the floor.
 */
export function resolveSqft(raw: {
  building_area_total?: string | number | null;
  living_area?: string | number | null;
  living_area_minimum?: string | number | null;
  living_area_maximum?: string | number | null;
  /** Pre-con Studio aliases when the list payload has not been normalized. */
  area_min?: string | number | null;
  area_max?: string | number | null;
  above_grade_finished_area?: string | null;
  public_remarks?: string | null;
  property_sub_type?: string | null;
}): { sqft: number | null; sqftLabel: string | null; isRange: boolean } {
  const min = toNumber(raw.living_area_minimum) ?? toNumber(raw.area_min);
  const max = toNumber(raw.living_area_maximum) ?? toNumber(raw.area_max);
  const isBand = Boolean(min && max && min > 0 && max > min);
  const living = toNumber(raw.living_area);
  const livingIsBandFloor = isBand && living !== null && living === min;

  // Land listings put the lot's acres in the building area ("0.41").
  const exact = [
    toNumber(raw.building_area_total),
    livingIsBandFloor ? null : living,
    toNumber(raw.above_grade_finished_area),
  ].find((value) => value !== null && value >= MIN_HOME_SQFT);
  if (exact) {
    return { sqft: exact, sqftLabel: `${formatNumber(exact)} sq ft`, isRange: false };
  }

  // Bands read as the board writes them ("1200-1399"), not reformatted.
  if (isBand && min && max) {
    return {
      sqft: min,
      sqftLabel: `${Math.round(min)}-${Math.round(max)} sq ft`,
      isRange: true,
    };
  }
  if (min && min > 0) {
    // "5000+" band: a floor, not a measurement.
    return { sqft: min, sqftLabel: `${Math.round(min)}+ sq ft`, isRange: true };
  }
  if (max && max > 0) {
    return { sqft: max, sqftLabel: `Under ${Math.round(max)} sq ft`, isRange: true };
  }

  // On land, a size in the remarks is what could be built, not what is there.
  if (/\bland\b/i.test(raw.property_sub_type ?? "")) return { sqft: null, sqftLabel: null, isRange: false };

  const fromRemarks = raw.public_remarks?.match(
    /(\d[\d,]*)\s*(?:sq\.?\s*ft|sqft|square\s*feet)/i,
  );
  if (fromRemarks?.[1]) {
    const n = toNumber(fromRemarks[1].replace(/,/g, ""));
    if (n && n > 0 && n < 100_000) {
      return { sqft: n, sqftLabel: `${formatNumber(n)} sq ft`, isRange: false };
    }
  }

  return { sqft: null, sqftLabel: null, isRange: false };
}

/**
 * Beds the way listings state them: "3+2" is three above grade plus two below
 * (basement). Falls back to the total when the feed does not split them.
 */
export function bedsLabelFrom(
  total: number | null,
  aboveGrade: unknown,
  belowGrade: unknown,
): string | null {
  const below = toNumber(belowGrade);
  const above = toNumber(aboveGrade) ?? (total !== null && below !== null ? total - below : null);
  if (above !== null && above >= 0 && below !== null && below > 0) return `${above}+${below}`;
  return total === null ? null : formatNumber(total);
}

/**
 * Baths as one total ("4"), never "3+1": the client keeps the x+y style for
 * bedrooms and kitchens only. The feed's total already includes partial
 * (half) baths.
 */
export function bathsLabelFrom(total: number | null): string | null {
  return total === null ? null : formatNumber(total);
}

/* -------------------------------------------------------------------------- */
/* Badges                                                                      */
/* -------------------------------------------------------------------------- */

const NEW_LISTING_DAYS = 7;
/** A price cut is only worth badging once it is a real move, not a rounding. */
const PRICE_DROP_MIN_PCT = 1;

/**
 * Open House and Price Drop are now derivable: mls-v2 exposes `next_open_house`
 * (G6) and `previous_list_price` / `price_change_timestamp` (G7). Both are still
 * optional on the payload, so every read is guarded — an older backend simply
 * yields no badge rather than a crash.
 *
 * Featured comes from the API only (`badge === "Featured"` or `is_featured`),
 * and wins over New / Price Drop so the Featured rail always shows it.
 * Otherwise: Open House → Price Drop → New → Exclusive.
 */
function deriveBadge(
  raw: BackendPropertySummary,
  status: PropertyStatus,
): PropertyBadge | null {
  if (status === "sold") return { label: "Sold", tone: "sold" };

  const featured = featuredBadge(raw);
  if (featured) return featured;

  if (isUpcomingOpenHouse(raw.next_open_house)) {
    const livestreamUrl = raw.next_open_house?.livestream_url?.trim();
    if (raw.has_livestream === true || livestreamUrl) {
      return { label: "Livestream", tone: "livestream" };
    }
    // "Open Sun 1:30 p.m." — the badge is only useful if it says when.
    const when = formatOpenHouse(
      raw.next_open_house?.start,
      raw.next_open_house?.end,
      "short",
    );
    return { label: when ? `Open ${when}` : "Open House", tone: "openHouse" };
  }

  const drop = priceDropPercent(raw);
  if (drop !== null && drop >= PRICE_DROP_MIN_PCT) {
    return { label: `Price Drop ${Math.round(drop)}%`, tone: "priceDrop" };
  }

  const age = daysSince(raw.original_entry_timestamp ?? raw.modification_timestamp ?? null);
  // Listed in the last 24 hours → "New today"; 1–7 days → "New".
  if (age !== null && age <= NEW_LISTING_DAYS) {
    return { label: age === 0 ? "New today" : "New", tone: "new" };
  }

  const category = (raw.category_type ?? "").toLowerCase();
  if (category.includes("exclusive")) return { label: "Exclusive", tone: "exclusive" };

  return null;
}

/** API `badge: "Featured"` or `is_featured: true` — never invent Featured otherwise. */
function featuredBadge(raw: BackendPropertySummary): PropertyBadge | null {
  const apiBadge = typeof raw.badge === "string" ? raw.badge.trim() : "";
  if (/^featured$/i.test(apiBadge)) {
    return { label: apiBadge, tone: "featured" };
  }
  if (raw.is_featured === true) {
    return { label: "Featured", tone: "featured" };
  }
  return null;
}

/** True when the feed carries an open house whose END is still in the future. */
function isUpcomingOpenHouse(
  event: BackendPropertySummary["next_open_house"],
): boolean {
  const end = event?.end ?? event?.start;
  if (!end) return false;
  const ends = Date.parse(end);
  return Number.isFinite(ends) && ends >= Date.now();
}

/**
 * Percentage cut from the previous list price, or null when there was no cut.
 * Increases return null — an upward revision is not a "price drop".
 */
function priceDropPercent(raw: BackendPropertySummary): number | null {
  const previous = toNumber(raw.previous_list_price);
  const current = toNumber(raw.list_price);
  if (!previous || !current || previous <= 0 || current <= 0) return null;
  if (current >= previous) return null;
  return ((previous - current) / previous) * 100;
}

/* -------------------------------------------------------------------------- */
/* Media                                                                       */
/* -------------------------------------------------------------------------- */

/** Make relative Django `/media/...` paths absolute against the API origin. */
function resolveMediaUrl(raw: string | null | undefined): string {
  const url = (raw || "").trim();
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith("//")) return `https:${url}`;
  if (!url.startsWith("/")) return url;
  const base =
    (typeof process !== "undefined" &&
      (process.env.NEXT_PUBLIC_API_BASE_URL || process.env.API_BASE_URL)) ||
    "";
  if (!base) return url;
  return `${base.replace(/\/$/, "")}${url}`;
}

function summaryImage(raw: BackendPropertySummary): string | null {
  const featured = resolveMediaUrl(raw.featured_image_url);
  if (featured) return featured;
  const url = resolveMediaUrl(raw.media?.media_url);
  return url || null;
}

function resolveInventoryKind(raw: BackendPropertySummary): InventoryKind {
  const kind = String(raw.inventory_kind ?? "").trim().toLowerCase();
  if (kind === "precon" || kind === "assignment") return kind;
  const key = String(raw.listing_key ?? "").toLowerCase();
  if (key.startsWith("precon-")) return "precon";
  if (key.startsWith("assignment-")) return "assignment";
  return "mls";
}

function resolveEntityId(
  raw: BackendPropertySummary,
  kind: InventoryKind,
): number | null {
  const direct = toNumber(raw.id);
  if (direct !== null && direct > 0) return direct;
  if (kind === "mls") return null;
  const key = String(raw.listing_key ?? "");
  const match = key.match(/^(?:precon|assignment)-(\d+)$/i);
  return match ? Number(match[1]) : null;
}

function inventoryBadge(
  raw: BackendPropertySummary,
  kind: InventoryKind,
): PropertyBadge | null {
  if (kind === "precon") {
    const stage = (raw.sales_stage || "").trim() as PreconSalesStage | "";
    const label = stage ? salesStageLabel(stage as PreconSalesStage) : null;
    if (label) return { label, tone: "precon" };
    return { label: "Preconstruction", tone: "precon" };
  }
  if (kind === "assignment") {
    return { label: "Assignment", tone: "assignment" };
  }
  return null;
}

function mapImages(media: BackendMedia[] | undefined): PropertyImage[] {
  if (!Array.isArray(media)) return [];
  return media
    .map((m, index) => {
      // Prefer the feed CDN URL. media_file is only for rare Cloudinary
      // uploads; when both exist, media_url is what DDF/AMPRE keep fresh.
      const rawUrl = m.media_url || m.url || m.media_file;
      return {
        url: resolveMediaUrl(rawUrl),
        category: m.media_category ?? null,
        isPreferred: Boolean(m.is_preferred),
        order: typeof m.order === "number" ? m.order : index,
      };
    })
    .filter((m) => m.url.length > 0)
    // Preferred photo leads the gallery, then the feed's own order.
    .sort((a, b) => {
      const preferred = Number(b.isPreferred) - Number(a.isPreferred);
      if (preferred !== 0) return preferred;
      return a.order - b.order;
    })
    .map(({ url, category, isPreferred }) => ({ url, category, isPreferred }));
}

/**
 * DDF often packs the community into City as "Toronto (Casa Loma)" while
 * leaving `city_region` empty. Split that so Municipality / Community Key
 * Facts (and city search) match the feed intent.
 */
export function parseCityAndCommunity(
  city: string | null | undefined,
  cityRegion: string | null | undefined,
  subdivision: string | null | undefined,
): { municipality: string | null; community: string | null } {
  const rawCity = city?.trim() || "";
  const region = cityRegion?.trim() || "";
  const sub = subdivision?.trim() || "";

  let municipality: string | null = rawCity || null;
  let fromParen: string | null = null;

  const match = rawCity.match(/^(.+?)\s*\((.+)\)\s*$/);
  if (match) {
    municipality = match[1].trim() || null;
    fromParen = match[2].trim() || null;
  }

  return {
    municipality,
    community: region || sub || fromParen || null,
  };
}

/** Unit # from the dedicated column, or from common address patterns when empty. */
export function deriveUnitNumber(
  unit: string | null | undefined,
  address: string | null | undefined,
): string | null {
  const explicit = unit?.trim();
  if (explicit) return explicit;
  const addr = address?.trim() || "";
  if (!addr) return null;
  const unitToken = addr.match(/\bunit\s*#?\s*([A-Za-z0-9-]+)\b/i);
  if (unitToken?.[1]) return unitToken[1];
  // "507 - 2450 BLOOR STREET W" — unit before the street number.
  const leading = addr.match(/^(\d+[A-Za-z]?)\s*[-–]\s*\d+/);
  return leading?.[1] ?? null;
}

/* -------------------------------------------------------------------------- */
/* Summary                                                                     */
/* -------------------------------------------------------------------------- */

export function mapPropertySummary(raw: BackendPropertySummary): PropertySummary {
  const inventoryKind = resolveInventoryKind(raw);
  const entityId = resolveEntityId(raw, inventoryKind);
  const status = normalizeStatus(raw.standard_status);
  const listPrice =
    toNumber(raw.list_price) ?? toNumber(raw.asking_price) ?? toNumber(raw.price);
  // Monthly rent. DDF / TRREB often fill total_actual_rent (or lease_amount)
  // AND still set list_price to the asking rent — treat any positive rent
  // field as a lease so For Rent / Watched grouping stays correct.
  // The backend's txn_type wins when sent: a sale listed at a $1 placeholder
  // can carry "1.00" in lease_amount too. Without it, amounts under $100 are
  // placeholders, not rents.
  const leaseAmount = toNumber(raw.lease_amount) ?? toNumber(raw.total_actual_rent);
  const txnType = raw.txn_type?.toLowerCase();
  const isLease =
    inventoryKind === "mls" &&
    (txnType === "rent" || txnType === "sale"
      ? txnType === "rent"
      : Boolean(leaseAmount && leaseAmount >= 100));
  const boardType = raw.board_property_type?.trim();
  const { label, uiType } = resolvePropertyType(
    raw.property_sub_type || (raw as { property_type?: string | null }).property_type,
    raw.structure_type,
    raw.property_attached_yn,
    raw.home_type,
  );
  const { municipality, community } = parseCityAndCommunity(
    raw.city,
    raw.city_region,
    raw.subdivision_name,
  );

  // building_area_total is the RESO primary; fall through LivingArea, the
  // DDF min/max band, above-grade, then a sqft mention in public remarks.
  const { sqft, sqftLabel, isRange: sqftIsRange } = resolveSqft(raw);
  const isPrecon = inventoryKind === "precon";
  const beds = isPrecon
    ? toNumber(raw.bedrooms_max) ?? raw.bedrooms_total ?? toNumber(raw.bedrooms) ?? null
    : raw.bedrooms_total ?? toNumber(raw.bedrooms) ?? null;
  const baths = isPrecon
    ? toNumber(raw.bathrooms_max) ?? raw.bathrooms_total_integer ?? toNumber(raw.bathrooms) ?? null
    : raw.bathrooms_total_integer ?? toNumber(raw.bathrooms) ?? null;
  // Pre-con shows plain max counts; MLS listings show "3+2" / "2+1" as stated.
  const bedsLabel = isPrecon
    ? beds === null ? null : formatNumber(beds)
    : bedsLabelFrom(beds, raw.bedrooms_above_grade, raw.bedrooms_below_grade);
  const bathsLabel = isPrecon
    ? baths === null ? null : formatNumber(baths)
    : bathsLabelFrom(baths);
  const kindBadge = inventoryBadge(raw, inventoryKind);
  const listingKey =
    raw.listing_key?.trim() ||
    (inventoryKind === "precon" && entityId != null
      ? `precon-${entityId}`
      : inventoryKind === "assignment" && entityId != null
        ? `assignment-${entityId}`
        : String(raw.id ?? ""));

  const title =
    (typeof raw.title === "string" && raw.title.trim()) ||
    (typeof raw.project_name === "string" && raw.project_name.trim()) ||
    null;
  const address =
    raw.unparsed_address?.trim() ||
    (typeof raw.address === "string" && raw.address.trim()) ||
    title ||
    ADDRESS_NOT_DISCLOSED;

  return {
    id: listingKey,
    entityId,
    inventoryKind,
    slug: typeof raw.slug === "string" && raw.slug.trim() ? raw.slug.trim() : null,
    title,
    salesStage:
      typeof raw.sales_stage === "string" && raw.sales_stage.trim()
        ? raw.sales_stage.trim()
        : null,
    developerName:
      (typeof raw.developer_name === "string" && raw.developer_name.trim()) ||
      (typeof raw.builder_name === "string" && raw.builder_name.trim()) ||
      null,
    projectName:
      typeof raw.project_name === "string" && raw.project_name.trim()
        ? raw.project_name.trim()
        : null,
    builderName:
      typeof raw.builder_name === "string" && raw.builder_name.trim()
        ? raw.builder_name.trim()
        : null,
    address,
    // Domain: neighbourhood = Community, community = Municipality.
    neighbourhood: community,
    community: municipality || (raw.city?.trim() || null),
    price: isLease ? leaseAmount : listPrice,
    isLease,
    beds,
    baths,
    bedsLabel,
    bathsLabel,
    type:
      inventoryKind === "precon"
        ? "Preconstruction"
        : inventoryKind === "assignment"
          ? "Assignment"
          : isLease && !uiType
            ? "Rental"
            : boardType
              ? propertyTypeName(boardType)
              : label,
    propertySubType:
      raw.property_sub_type?.trim() ||
      (typeof (raw as { property_type?: string }).property_type === "string"
        ? (raw as { property_type: string }).property_type.trim()
        : null) ||
      null,
    uiType: isLease ? "Rental" : uiType,
    sqft,
    sqftLabel,
    sqftIsRange,
    status,
    boardStatus: raw.mls_status ?? null,
    badge: kindBadge ?? deriveBadge(raw, status),
    isFeatured:
      raw.is_featured === true || /^featured$/i.test(String(raw.badge ?? "").trim()),
    mls:
      inventoryKind === "mls"
        ? raw.listing_id?.trim() || raw.listing_key
        : inventoryKind === "precon"
          ? raw.listing_id?.trim() ||
            (entityId != null ? preconPublicId(entityId) : `HA${listingKey}`)
          : entityId != null
            ? assignmentPublicId(entityId)
            : title || listingKey,
    image: summaryImage(raw),
    photosCount: raw.photos_count ?? 0,
    latitude: toNumber(raw.latitude),
    longitude: toNumber(raw.longitude),
    postalCode: raw.postal_code?.trim() || null,
    yearBuilt: validYearBuilt(raw.year_built),
    description: raw.public_remarks?.trim() || null,
    statusChangedAt: raw.status_change_timestamp ?? null,
    listedAt: raw.original_entry_timestamp ?? null,
    closePrice: toNumber(raw.close_price),
    closeDate: raw.close_date ?? null,
    // Sold and leased data is TRREB's, whichever feed first sent the home.
    realtorUrl: inventoryKind === "mls" && !isClosed(raw.standard_status) ? realtorListingUrl(raw.listing_url) : null,
    soldLocked: raw.sold_locked === true,
    previousListPrice: toNumber(raw.previous_list_price),
    priceChangedAt: raw.price_change_timestamp ?? null,
    nextOpenHouse:
      raw.next_open_house?.start
        ? {
            start: raw.next_open_house.start,
            end: raw.next_open_house.end ?? null,
            livestreamUrl: raw.next_open_house.livestream_url?.trim() || null,
          }
        : null,
    hasLivestream:
      raw.has_livestream === true ||
      Boolean(raw.next_open_house?.livestream_url?.trim()),
    garageSpaces:
      toNumber(raw.garage_spaces) ??
      // "0 garages" beside "has a garage" means the count was not given.
      (toNumber(raw.garages) === 0 && raw.garage_yn === true ? null : toNumber(raw.garages)),
    lotSizeLabel: lotSizeLabel(raw),
    listingBrokerage:
      (typeof raw.listing_brokerage === "string" && raw.listing_brokerage.trim()) ||
      (typeof raw.list_office_name === "string" && raw.list_office_name.trim()) ||
      null,
  };
}

/* -------------------------------------------------------------------------- */
/* Detail                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Lot size for a card. The boards send "49.2 x 101.7 FT", sometimes with a
 * note after ";" ("50 x 114.8 FT ; Premium lot"), or only an area in acres.
 */
export function lotSizeLabel(raw: {
  lot_size_dimensions?: string | null;
  lot_size_area?: string | number | null;
  lot_size_units?: string | null;
}): string | null {
  const text = (raw.lot_size_dimensions ?? "")
    .split(";")[0]
    .replace(/^unit\s*=\s*/i, "")
    .replace(/\s*[x×]\s*/gi, " x ")
    .replace(/\bft\b\.?/gi, "ft")
    .replace(/\bac\b\.?/gi, "acres")
    .replace(/\birr\b\.?/gi, "irregular")
    .replace(/\s+/g, " ")
    .trim();
  if (/[1-9]/.test(text)) return text.length <= 60 ? text : null;
  const area = toNumber(raw.lot_size_area == null ? null : String(raw.lot_size_area));
  const units = raw.lot_size_units?.trim();
  return area && area > 0 && units ? `${formatNumber(area)} ${units.toLowerCase()}` : null;
}

/** Second measure in "35 x 110 ft". The feed stores both in one string. */
function lotDepthLabel(dimensions: string | null | undefined): string | null {
  const parts = (dimensions ?? "")
    .split(/[x×]/i)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length < 2) return null;
  return /ft/i.test(parts[1]) ? parts[1] : `${parts[1]} ft`;
}

/**
 * Condo floor / suite level from room rows. Skips house-style levels
 * (Main / Second / Basement) the same way the AVM report does.
 */
export function deriveCondoLevel(rooms: BackendRoom[] | null | undefined): string | null {
  if (!rooms?.length) return null;
  for (const room of rooms) {
    const raw = (room.room_level || "").trim();
    if (!raw) continue;
    const lower = raw.toLowerCase();
    if (
      /(main|second|third|fourth|basement|lower|ground|upper|sub-)/.test(lower)
    ) {
      continue;
    }
    return titleCase(raw) ?? raw;
  }
  return null;
}

/** True/false when feed text mentions a locker; null when there is nothing to scan. */
export function deriveLocker(
  ...blobs: Array<string | null | undefined>
): boolean | null {
  const joined = blobs.filter(Boolean).join(" ").toLowerCase();
  if (!joined.trim()) return null;
  if (/\b(?:no|without|not)\s+locker\b/.test(joined) || /\blocker\s*[:=]\s*no\b/.test(joined)) {
    return false;
  }
  return /\blocker\b/.test(joined);
}

/**
 * Board calendar day (YYYY-MM-DD) in America/Toronto.
 * Bare dates ("2026-10-07") are kept as written; timestamps convert to Toronto.
 */
function listingCalendarDay(value: string): string | null {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString("en-CA", { timeZone: LISTING_TIME_ZONE });
}

/**
 * Calendar days from list entry to close (sold) or today (active), in Toronto.
 * Matches mls-v2 `avm_report._days_on_market` (date difference, not elapsed hours).
 * Using Math.floor(ms / 86400000) under-counts by one whenever the listing
 * timestamp is later in the day than "now" on the end date.
 */
export function deriveDaysOnMarket(
  listedAt: string | null | undefined,
  closeDate: string | null | undefined,
): number | null {
  if (!listedAt) return null;
  const startDay = listingCalendarDay(listedAt);
  if (!startDay) return null;
  const endDay = closeDate ? listingCalendarDay(closeDate) : listingCalendarDay(new Date().toISOString());
  if (!endDay) return null;
  // Noon UTC avoids DST edge cases when subtracting calendar days.
  const days = Math.round(
    (Date.parse(`${endDay}T12:00:00Z`) - Date.parse(`${startDay}T12:00:00Z`)) / 86_400_000,
  );
  return days >= 0 ? days : null;
}

/**
 * Rented equipment under contract (HWT, etc.). Prefer OtherEquipment; fall
 * back to inclusions only when they clearly describe a rental.
 */
export function deriveRentalItems(
  otherEquipment: string | null | undefined,
  inclusions: string | null | undefined,
): string | null {
  const equipment = otherEquipment?.trim();
  if (equipment) return titleCase(equipment);
  const text = inclusions?.trim();
  if (!text) return null;
  if (!/rental|hot\s*water|hwt|\bleased\b/i.test(text)) return null;
  return titleCase(text);
}

/** A row only when the feed has a value; empty facts are left out, not "-". */
/**
 * Every mapped row is kept so the Listing Details table shows which fields the
 * feed sends: a field with no value comes back as `missing` with an em dash.
 */
function fact(label: string, value: string | number | null | undefined): PropertyFact {
  const text = value === null || value === undefined ? "" : String(value).trim();
  if (!text || text === EMPTY || text === "-") return { label, value: EMPTY, missing: true };
  return { label, value: text };
}

function groupColumns(title: string, left: PropertyFact[], right: PropertyFact[]) {
  return {
    title,
    left,
    right,
    // Only the fields that have a value.
    facts: [...left, ...right].filter((row) => !row.missing),
  };
}

function trimRoomDim(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed || null;
}

/**
 * Metric fallback when API `dimensions_m` is missing.
 * TREB length/width are metres — never invent feet/inches.
 */
export function formatRoomDimensions(room: BackendRoom): string | null {
  const fromApi = trimRoomDim(room.dimensions_m);
  if (fromApi) return fromApi;

  const length = room.room_length != null ? String(room.room_length).trim() : "";
  const width = room.room_width != null ? String(room.room_width).trim() : "";
  if (!length && !width) {
    return trimRoomDim(room.room_dimensions);
  }

  const units = (room.room_length_width_units || "").trim();
  // TREB uses Metres/Meters; blank units also mean metres on TREB.
  const metric = !units || /^(m|meters?|metres?)$/i.test(units);
  const pair = length && width ? `${length} × ${width}` : length || width;
  if (metric) return `${pair} m`;
  // Non-metric unit label from the feed (rare) — keep as-is, still no ft/in conversion.
  return units ? `${pair} ${units}` : pair;
}

export function mapPropertyRoom(room: BackendRoom): {
  name: string | null;
  level: string | null;
  dimensionsM: string | null;
  dimensionsFt: string | null;
  dimensionsDisplay: string | null;
  notes: string | null;
} {
  return {
    name: titleCase(room.room_type),
    level: titleCase(room.room_level),
    dimensionsM: formatRoomDimensions(room),
    dimensionsFt: trimRoomDim(room.dimensions_ft),
    dimensionsDisplay: trimRoomDim(room.dimensions_display),
    notes: trimRoomDim(room.room_description),
  };
}

function mapWashroomRow(room: BackendWashroom | BackendRoom): PropertyWashroom {
  const asRoom = room as BackendRoom;
  return {
    type: titleCase(room.room_type ?? null),
    level: titleCase(room.room_level ?? null),
    description: trimRoomDim(room.room_description) || piecesLabelFromRoom(room),
    dimensionsM: formatRoomDimensions(asRoom),
    dimensionsFt: trimRoomDim(room.dimensions_ft),
    dimensionsDisplay: trimRoomDim(room.dimensions_display),
  };
}

/** "4 Pc" from description or type when the feed only encodes pieces in the name. */
function piecesLabelFromRoom(room: BackendWashroom | BackendRoom): string | null {
  const blob = `${room.room_type ?? ""} ${room.room_description ?? ""}`;
  const match = blob.match(/(\d+)\s*[- ]?\s*(?:pc|pcs|piece)/i);
  return match ? `${match[1]} Pc` : null;
}

/** Prefer `washroom_info[]` (count / pieces / level) when the API sends it. */
export function mapWashroomInfo(
  rows: BackendWashroomInfo[] | null | undefined,
): PropertyWashroomInfo[] {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const out: PropertyWashroomInfo[] = [];
  for (const row of rows) {
    const count =
      typeof row.count === "number" && Number.isFinite(row.count) ? row.count : null;
    if (count === null || count <= 0) continue;
    const pieces =
      row.pieces === null || row.pieces === undefined || row.pieces === ""
        ? null
        : String(row.pieces).trim() || null;
    out.push({
      count,
      pieces,
      level: titleCase(typeof row.level === "string" ? row.level : null),
    });
  }
  return out;
}

/**
 * Prefer API `washrooms[]` (already filtered). Fallback: bath/wash/powder
 * rows from `rooms` — never invent rows from bathrooms_total_integer alone.
 */
export function mapWashrooms(
  washrooms: BackendWashroom[] | null | undefined,
  rooms: BackendRoom[] | null | undefined,
): PropertyWashroom[] {
  if (Array.isArray(washrooms) && washrooms.length > 0) {
    return washrooms.map(mapWashroomRow).filter((row) => row.type);
  }
  return deriveWashrooms(rooms);
}

/** Bathroom / washroom / powder rows from the rooms array (legacy fallback). */
export function deriveWashrooms(rooms: BackendRoom[] | null | undefined): PropertyWashroom[] {
  if (!rooms?.length) return [];
  const out: PropertyWashroom[] = [];
  for (const room of rooms) {
    const type = (room.room_type || "").trim();
    if (!type) continue;
    if (!/bath|wash\s*room|powder/i.test(type)) continue;
    out.push(mapWashroomRow(room));
  }
  return out;
}

/** Inclusion chips — prefer `inclusions_list`, then split inclusions, then appliances. */
export function collectInclusions(raw: BackendPropertyDetail): string[] {
  if (Array.isArray(raw.inclusions_list) && raw.inclusions_list.length > 0) {
    return dedupeLabels(raw.inclusions_list);
  }
  const fromInclusions = splitFeatures(
    typeof raw.inclusions === "string" ? raw.inclusions : null,
  );
  if (fromInclusions.length > 0) return dedupeLabels(fromInclusions);
  return dedupeLabels(splitFeatures(raw.appliances));
}

export function inclusionsSentence(raw: BackendPropertyDetail): string | null {
  if (typeof raw.inclusions === "string" && raw.inclusions.trim()) {
    return raw.inclusions.trim();
  }
  return null;
}

function yesNoFromUnknown(value: unknown): string | null {
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (/^(y|yes|true|1)$/i.test(trimmed)) return "Yes";
    if (/^(n|no|false|0|none)$/i.test(trimmed)) return "No";
    return titleCase(trimmed);
  }
  return null;
}

function parseLockerFlag(
  locker: unknown,
  ...featureBlobs: Array<string | null | undefined>
): boolean | null {
  if (typeof locker === "boolean") return locker;
  if (typeof locker === "string") {
    const trimmed = locker.trim();
    if (!trimmed) return deriveLocker(...featureBlobs);
    if (/^(n|no|false|0|none)$/i.test(trimmed)) return false;
    if (/^(y|yes|true|1)$/i.test(trimmed)) return true;
    // Free-text locker type (e.g. "Owned") counts as yes.
    return true;
  }
  return deriveLocker(...featureBlobs);
}

function livingAreaRangeLabel(raw: BackendPropertyDetail): string | null {
  if (typeof raw.living_area_range === "string" && raw.living_area_range.trim()) {
    return raw.living_area_range.trim();
  }
  const min = toNumber(raw.living_area_minimum);
  const max = toNumber(raw.living_area_maximum);
  if (min !== null && max !== null && max >= min) {
    return `${Math.round(min)}-${Math.round(max)}`;
  }
  return null;
}

function parkingSpacesLabel(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) return formatNumber(value);
  if (typeof value === "string" && value.trim()) return value.trim();
  return null;
}

function dedupeLabels(parts: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of parts) {
    const label = typeof part === "string" ? part.trim() : "";
    if (!label) continue;
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(label);
  }
  return out;
}

function deriveLaundryLevel(rooms: BackendRoom[] | null | undefined): string | null {
  if (!rooms?.length) return null;
  for (const room of rooms) {
    if (!/laundry/i.test(room.room_type || "")) continue;
    return titleCase(room.room_level);
  }
  return null;
}

function yesNoFromFlag(value: boolean | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  return value ? "Yes" : "No";
}

/** TRREB ApproximateAge band, read: "6-15" → [6, 15], "100+" → [100, null], "New" → [0, 0]. */
function ageBand(raw: string | null | undefined): [number, number | null] | null {
  const text = raw?.trim().toLowerCase() ?? "";
  if (!text) return null;
  if (/^new\b/.test(text)) return [0, 0];
  const range = text.match(/^(\d+)\s*[-–]\s*(\d+)/);
  if (range) return [Number(range[1]), Number(range[2])];
  const plus = text.match(/^(\d+)\s*\+/);
  if (plus) return [Number(plus[1]), null];
  const single = text.match(/^(\d+)$/);
  if (single) return [Number(single[1]), Number(single[1])];
  return null;
}

/** Approx. age as the board states it: "6-15 years", "100+ years", "New". */
export function approximateAgeLabel(raw: string | null | undefined): string | null {
  const text = raw?.trim() ?? "";
  if (!text) return null;
  const band = ageBand(text);
  if (!band) return text;
  const [low, high] = band;
  if (low === 0 && high === 0) return "New";
  if (high === null) return `${low}+ years`;
  if (low === high) return `${low} year${low === 1 ? "" : "s"}`;
  return `${low}-${high} years`;
}

/**
 * A feed year built worth showing: a whole year from 1800 up to two years
 * ahead (new builds list their completion year). Anything else is dropped.
 */
export function validYearBuilt(value: unknown, now = new Date()): number | null {
  const year = typeof value === "string" ? Number(value.trim()) : value;
  if (typeof year !== "number" || !Number.isInteger(year)) return null;
  return year >= 1800 && year <= now.getFullYear() + 2 ? year : null;
}

/**
 * Year built read from an age band when the feed has no YearBuilt: "6-15" in
 * 2026 → "2011-2020 (approx.)". Shown as a range, never as one exact year.
 */
export function yearBuiltFromAgeBand(raw: string | null | undefined, now = new Date()): string | null {
  const band = ageBand(raw);
  if (!band) return null;
  const year = now.getFullYear();
  const [low, high] = band;
  if (low === 0 && high === 0) return "New construction";
  if (high === null) return `Before ${year - low} (approx.)`;
  if (low === high) return `${year - low} (approx.)`;
  return `${year - high}-${year - low} (approx.)`;
}

/**
 * Data source by the feed the listing came from. DDF (CREA) listing keys are
 * all digits; AMPRE (TRREB / PropTx) keys are the board MLS number, which
 * starts with a letter. A home TRREB sent first keeps its board key once CREA
 * sends it too, but then shows CREA's data and REALTOR.ca link, so the link
 * decides, as it does for the card's credit and the page's footnote.
 * A sold or leased home is TRREB's: CREA's feed only has homes on the market,
 * so the sold price and date always come from TRREB.
 * Anything else keeps the board name from the feed.
 */
export function listingDataSource(
  listingKey: string,
  inventoryKind: string,
  boardFallback: string | null,
  realtorUrl: string | null = null,
  closed = false,
): string | null {
  if (inventoryKind === "mls") {
    if (closed) return "TRREB (PropTx)";
    if (realtorUrl) return "CREA DDF";
    const key = listingKey.trim();
    if (/^\d+$/.test(key)) return "CREA DDF";
    if (/^[A-Za-z]/.test(key)) return "TRREB (PropTx)";
  }
  return boardFallback;
}

/** "4-year-new" / "built in 2022" in remarks when YearBuilt is blank. */
export function deriveYearBuiltFromRemarks(
  remarks: string | null | undefined,
  now = new Date(),
): number | null {
  if (!remarks) return null;
  const builtIn = remarks.match(/\bbuilt\s+in\s+(\d{4})\b/i);
  if (builtIn?.[1]) {
    const year = Number(builtIn[1]);
    if (year >= 1800 && year <= now.getFullYear() + 1) return year;
  }
  const ageNew = remarks.match(/(\d+)\s*[- ]?\s*year(?:s)?[ -]?new\b/i);
  if (ageNew?.[1]) {
    const age = Number(ageNew[1]);
    if (age >= 0 && age < 300) return now.getFullYear() - age;
  }
  return null;
}

/**
 * Kitchen count + family-room flag from room rows (same signals as the AVM
 * report) when the dedicated feed columns are empty.
 */
export function deriveRoomSignals(rooms: BackendRoom[] | null | undefined): {
  kitchens: number | null;
  familyRoom: boolean | null;
} {
  if (!rooms?.length) return { kitchens: null, familyRoom: null };
  let kitchens = 0;
  let familyRoom = false;
  for (const room of rooms) {
    const type = (room.room_type || "").toLowerCase();
    if (type.includes("kitchen")) kitchens += 1;
    if (type.includes("family")) familyRoom = true;
  }
  return {
    kitchens: kitchens > 0 ? kitchens : null,
    // Rooms were listed — absence of a family room is a real "No", not unknown.
    familyRoom,
  };
}

export function mapPropertyDetail(raw: BackendPropertyDetail): PropertyDetail {
  const summary = mapPropertySummary(raw as unknown as BackendPropertySummary);
  const images = mapImages(raw.media);

  const taxAnnual = toNumber(raw.tax_annual_amount);
  const assocFee = toNumber(raw.association_fee);
  const lotFrontage = toNumber(raw.frontage_length_numeric);

  const below = toNumber(raw.bedrooms_below_grade);
  // "3+1" only when the feed splits beds; null keeps the plain total elsewhere.
  const bedsLabel =
    below !== null && below > 0
      ? bedsLabelFrom(summary.beds, raw.bedrooms_above_grade, raw.bedrooms_below_grade)
      : null;
  const roomSignals = deriveRoomSignals(raw.rooms);
  const roomCountFromRooms = (raw.rooms ?? []).filter((room) =>
    titleCase(room.room_type),
  ).length;
  const roomCount =
    (typeof raw.rooms_count === "number" && raw.rooms_count > 0
      ? raw.rooms_count
      : null) ??
    (typeof raw.rooms_total === "number" && raw.rooms_total > 0
      ? raw.rooms_total
      : null) ??
    roomCountFromRooms;

  const level = deriveCondoLevel(raw.rooms);
  const locker = parseLockerFlag(
    raw.locker,
    raw.building_features,
    raw.parking_features,
    raw.interior_features,
    raw.lot_features,
  );
  const daysOnMarket = deriveDaysOnMarket(
    raw.original_entry_timestamp ?? summary.listedAt,
    raw.close_date ?? summary.closeDate,
  );
  const rentalItems = deriveRentalItems(raw.other_equipment, raw.inclusions);
  const unitNumber = deriveUnitNumber(raw.unit_number, raw.unparsed_address);
  const style = titleCase(raw.architectural_style);
  const basement = titleCase(raw.basement);
  const associationFeeIncludes = titleCase(raw.association_fee_includes);
  const lotDepth = lotDepthLabel(raw.lot_size_dimensions);
  const sqftAboveGrade = toNumber(raw.above_grade_finished_area);
  const resolvedArea = resolveSqft(raw);
  const sqft = summary.sqft ?? resolvedArea.sqft;
  const sqftLabel = resolvedArea.sqftLabel;
  const kitchens = raw.kitchens ?? roomSignals.kitchens;
  const familyRoom =
    typeof raw.family_room === "boolean"
      ? raw.family_room
      : roomSignals.familyRoom;
  // Prefer detail aliases (garage_spaces / garage_type), then legacy columns.
  const parkingFeatures = (raw.parking_features || "").toLowerCase();
  const statedGarages = toNumber(raw.garage_spaces) ?? toNumber(raw.garages);
  const garageSpaces =
    // "0 garages" beside "has a garage" means the count was not given.
    (statedGarages === 0 && raw.garage_yn === true ? null : statedGarages) ??
    (/(garage|carport)/.test(parkingFeatures) ? raw.parking_total ?? null : null);
  const garageTypeLabel =
    (typeof raw.garage_type === "string" && raw.garage_type.trim()) ||
    titleCase(raw.garage_size) ||
    null;
  const garageYnLabel =
    yesNoFromUnknown(raw.garage_yn) ||
    (garageSpaces !== null
      ? garageSpaces > 0
        ? "Yes"
        : "No"
      : garageTypeLabel
        ? "Yes"
        : yesNoFromFlag(
            /(garage|carport)/.test(parkingFeatures)
              ? true
              : raw.garage_yn === false
                ? false
                : null,
          ));
  const stories = raw.stories ?? null;
  const ownership = titleCase(raw.common_interest);
  // Only the year the feed publishes. No guessing from the description or the
  // age band: a wrong year is worse than none (the age band has its own row).
  const yearBuilt = validYearBuilt(raw.year_built) ?? summary.yearBuilt;
  // TRREB sends an age band ("6-15") instead of YearBuilt for most homes.
  const approximateAge = approximateAgeLabel(raw.approximate_age);
  const yearBuiltLabel = yearBuilt;
  const propertyAge =
    yearBuilt != null && yearBuilt > 1800
      ? Math.max(0, new Date().getFullYear() - yearBuilt)
      : null;
  const potlMonthlyFees = toNumber(
    raw.potl_monthly_fees !== undefined && raw.potl_monthly_fees !== null
      ? String(raw.potl_monthly_fees)
      : null,
  );
  // Keep brokerage casing from the feed (e.g. "LePage"); don't titleCase.
  const listingBrokerage =
    (typeof raw.listing_brokerage === "string" && raw.listing_brokerage.trim()) ||
    (typeof raw.list_office_name === "string" && raw.list_office_name.trim()) ||
    null;
  // Prefer detail aliases as returned (preserve casing like "2-Storey").
  const exteriorLabel =
    (typeof raw.exterior === "string" && raw.exterior.trim()) ||
    titleCase(raw.construction_materials) ||
    titleCase(raw.exterior_features);
  const styleLabel =
    (typeof raw.style === "string" && raw.style.trim()) || style;
  const originalListPrice = toNumber(raw.original_list_price);
  const originalListLabel =
    originalListPrice === null
      ? null
      : summary.isLease
        ? formatLeasePrice(originalListPrice)
        : formatPrice(originalListPrice);
  const livingAreaRange = livingAreaRangeLabel(raw);
  const sizeLabel = livingAreaRange
    ? /sq\.?\s*ft|sqft/i.test(livingAreaRange)
      ? livingAreaRange
      : `${livingAreaRange} sq ft`
    : sqftLabel;
  const sqftAboveFromAlias = toNumber(raw.square_feet_above_ground);
  const frontingOn =
    (typeof raw.fronting_on === "string" && raw.fronting_on.trim()) ||
    titleCase(raw.direction_faces);
  const linkLabel = yesNoFromUnknown(raw.link);
  const laundryLabel =
    (typeof raw.laundry_level === "string" && raw.laundry_level.trim()) ||
    titleCase(raw.laundry_features) ||
    deriveLaundryLevel(raw.rooms);
  // Lot, cross street, possession, legal description and PIN are left off the
  // detail page for every transaction type, by request.
  const parkingDriveSpaces =
    parkingSpacesLabel(raw.parking_drive_spaces) ||
    parkingSpacesLabel(raw.open_parking_spaces) ||
    (() => {
      const driveSpacesMatch = (raw.parking_features || "").match(
        /(\d+)\s*(?:drive|driveway|parking\s*drive)/i,
      );
      return driveSpacesMatch ? driveSpacesMatch[1] : null;
    })();

  const maintenanceLabel = assocFee
    ? `${formatPrice(assocFee)}${raw.association_fee_frequency ? ` / ${raw.association_fee_frequency.toLowerCase()}` : ""}`
    : null;
  const daysOnMarketLabel =
    daysOnMarket === null
      ? null
      : `${daysOnMarket} day${daysOnMarket === 1 ? "" : "s"}`;
  const taxYear =
    typeof raw.tax_year === "number" && Number.isFinite(raw.tax_year) ? raw.tax_year : null;
  const taxLabel = taxAnnual
    ? taxYear
      ? `${formatPrice(taxAnnual)} / ${taxYear}`
      : formatPrice(taxAnnual)
    : null;
  const ageLabel =
    propertyAge === null
      ? null
      : `${propertyAge} year${propertyAge === 1 ? "" : "s"}`;
  const dataSource = listingDataSource(
    summary.id,
    summary.inventoryKind,
    titleCase(raw.origin_system_name) || titleCase(raw.list_aor),
    summary.realtorUrl,
    isClosed(raw.standard_status),
  );
  const aboveGradeSqftResolved =
    (sqftAboveFromAlias && sqftAboveFromAlias > 0 ? sqftAboveFromAlias : null) ??
    (sqftAboveGrade && sqftAboveGrade > 0 ? sqftAboveGrade : null);
  const aboveGradeLabel =
    aboveGradeSqftResolved !== null
      ? `${formatNumber(aboveGradeSqftResolved)} sq ft`
      : null;
  const fireplaceLabel =
    typeof raw.fireplace_yn === "boolean"
      ? raw.fireplace_yn
        ? raw.fireplaces_total && raw.fireplaces_total > 0
          ? `Yes (${raw.fireplaces_total})`
          : "Yes"
        : "No"
      : raw.fireplaces_total != null
        ? raw.fireplaces_total > 0
          ? String(raw.fireplaces_total)
          : "No"
        : null;
  const poolLabel = titleCase(raw.pool_features);
  const inclusionsList = collectInclusions(raw);
  const inclusionsText = inclusionsSentence(raw);
  const washroomInfo = mapWashroomInfo(raw.washroom_info);
  const washrooms =
    washroomInfo.length > 0 ? [] : mapWashrooms(raw.washrooms, raw.rooms);
  const bathroomsTotal =
    typeof raw.bathrooms_total_integer === "number" ? raw.bathrooms_total_integer : null;
  const bathroomsPartial =
    typeof raw.bathrooms_partial === "number" ? raw.bathrooms_partial : null;
  const bathroomsFull =
    typeof raw.bathrooms_full === "number" ? raw.bathrooms_full : null;

  // Listing Details — Overview / More details columns match the mockup order.
  // Missing values are kept as "—" rows so feed coverage is visible.
  const allGroups = [
    groupColumns(
      "Overview",
      [
        fact("Listing #", summary.mls),
        fact("Data source", dataSource),
        fact("Ownership / Title", ownership),
        fact("Area", titleCase(raw.city_region) || null),
        fact("Address", summary.address),
        fact("Postal code", summary.postalCode),
        // The board's band when it sent one; otherwise worked out from the year built.
        fact("Approx. age", approximateAge ?? ageLabel),
      ],
      [
        fact("Status", statusLabel(summary.status, summary.isLease, summary.boardStatus)),
        fact("Property tax/year", taxLabel),
        fact("Property type", summary.type),
        ...(raw.board_property_type?.trim() && propertyTypeName(raw.board_property_type.trim()) !== summary.type ? [fact("Board property type", raw.board_property_type.trim())] : []),
        fact("Municipality", summary.community),
        fact("Community", summary.neighbourhood),
        fact("Listing brokerage", listingBrokerage),
        fact("Size", sizeLabel),
      ],
    ),
    groupColumns(
      "More details",
      [
        fact(
          "Lot frontage",
          lotFrontage ? `${formatNumber(lotFrontage)} ft` : null,
        ),
        fact("Original list price", originalListLabel),
        fact("Fronting on", frontingOn),
        fact("Square feet above ground", aboveGradeLabel),
        fact("Garage", garageYnLabel),
        fact(
          "Garage parking spaces",
          garageSpaces === null ? null : formatNumber(garageSpaces),
        ),
        fact("Rooms", roomCount || null),
        fact("Number of bedrooms", bedsLabel ?? summary.beds),
        fact("Number of kitchens", kitchens),
        fact("Link", linkLabel),
        fact("Number of floors", stories),
        fact("Locker", yesNoFromFlag(locker)),
        fact("Maintenance", maintenanceLabel),
        fact("Exterior", exteriorLabel),
        fact("Fireplace", fireplaceLabel),
        fact("Laundry level", laundryLabel),
        fact("Water", titleCase(raw.water_source)),
        fact("Heating", titleCase(raw.heating)),
      ],
      [
        fact("Lot depth", lotDepth),
        fact("CDOM", daysOnMarketLabel),
        fact("Style", styleLabel),
        fact("Basement", basement),
        fact("Garage type", garageTypeLabel),
        fact(
          "Total parking spaces",
          raw.parking_total === null || raw.parking_total === undefined
            ? null
            : formatNumber(raw.parking_total),
        ),
        fact("Family room", yesNoFromFlag(familyRoom)),
        fact("Number of washrooms", summary.bathsLabel ?? summary.baths),
        // Left out altogether, not "Not provided", when the board gives none.
        ...(yearBuiltLabel === null ? [] : [fact("Year built", yearBuiltLabel)]),
        fact(
          "POTL monthly fee",
          potlMonthlyFees === null ? null : formatPrice(potlMonthlyFees),
        ),
        fact("Level", level),
        fact("Unit #", unitNumber),
        fact("Included in maintenance cost", associationFeeIncludes),
        fact("Parking drive spaces", parkingDriveSpaces),
        fact("Pool", poolLabel),
        fact("Under contract", rentalItems),
        fact("Sewer", titleCase(raw.sewer)),
        fact("Cooling", titleCase(raw.cooling)),
      ],
    ),
  ];
  const factGroups = allGroups;

  const features = collectFeatures(raw);

  return {
    ...summary,
    sqft: sqft && sqft > 0 ? sqft : null,
    yearBuilt,
    // Detail carries the full media array; prefer it over the summary's single image.
    image: images[0]?.url ?? summary.image,
    images,
    rooms: (raw.rooms ?? [])
      .map(mapPropertyRoom)
      .filter((r) => r.name !== null),
    unitNumber,
    stateOrProvince: raw.state_or_province?.trim() || null,
    lotFrontage,
    lotDepth,
    lotSizeDimensions: raw.lot_size_dimensions?.trim() || null,
    parkingTotal: raw.parking_total ?? null,
    bedsLabel,
    garageSpaces,
    taxAnnualAmount: taxAnnual,
    associationFee: assocFee,
    associationFeeFrequency: raw.association_fee_frequency?.trim() || null,
    associationFeeIncludes,
    style: styleLabel,
    level,
    locker,
    basement,
    kitchens,
    daysOnMarket,
    sqftAboveGrade: aboveGradeSqftResolved,
    familyRoom,
    stories,
    ownership,
    propertyAge,
    potlMonthlyFees,
    rentalItems,
    frontingOn: frontingOn || null,
    exterior: exteriorLabel || null,
    laundryLevel: laundryLabel || null,
    fireplace: fireplaceLabel || null,
    pool: poolLabel || null,
    inclusionsList,
    inclusionsText,
    washroomInfo,
    washrooms,
    bathroomsTotal,
    bathroomsPartial,
    bathroomsFull,
    features,
    factGroups,
    virtualTourUrl: httpUrl(raw.virtual_tour_url),
    realtorUrl: summary.realtorUrl,
    creaContent:
      summary.inventoryKind === "mls" &&
      (/^\d+$/.test(summary.id.trim()) || realtorListingUrl(raw.listing_url) !== null),
  };
}

/** Only http(s) tour links are rendered. Anything else is dropped. */
function httpUrl(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * Feature chips — prefer API `features[]`, then `interior_features_list[]`,
 * then split `interior_features`. Never mix appliances / exterior materials.
 */
export function collectFeatures(raw: BackendPropertyDetail): string[] {
  if (Array.isArray(raw.features) && raw.features.length > 0) {
    return dedupeLabels(raw.features).slice(0, 48);
  }
  if (Array.isArray(raw.interior_features_list) && raw.interior_features_list.length > 0) {
    return dedupeLabels(raw.interior_features_list).slice(0, 48);
  }
  return dedupeLabels(splitFeatures(raw.interior_features)).slice(0, 48);
}

/* -------------------------------------------------------------------------- */
/* Facets & user                                                               */
/* -------------------------------------------------------------------------- */

export function mapPropertyTypeFacet(raw: BackendPropertyTypeFacet): PropertyTypeFacet {
  const fromApi = (raw.ui_type ?? "").trim();
  if (fromApi && (UI_PROPERTY_TYPES as readonly string[]).includes(fromApi)) {
    return {
      value: raw.value,
      label: raw.label || fromApi,
      count: raw.count,
      uiType: fromApi as UiPropertyType,
    };
  }
  const { label, uiType } = normalizePropertyType(raw.value);
  return {
    value: raw.value,
    label: label ?? raw.label,
    count: raw.count,
    uiType,
  };
}

/** Display name for nav / account UI when the profile name fields are sparse. */
export function displayNameFromProfile(
  raw: Pick<BackendUserProfile, "name" | "first_name" | "last_name" | "email">,
): string {
  const composed = [raw.first_name, raw.last_name]
    .map((part) => (part ?? "").trim())
    .filter(Boolean)
    .join(" ");
  const named = (raw.name ?? "").trim() || composed;
  if (named) return named;
  const email = (raw.email ?? "").trim();
  if (!email) return "";
  const local = email.split("@")[0] ?? email;
  return local
    .replace(/[._+-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function mapUser(raw: BackendUserProfile): AuthUser {
  const isStaff = Boolean(raw.is_staff);
  const isSuspended = raw.is_suspended === true;
  // A backend from before RBAC sends no `studio_permissions`: derive them from
  // the old flags so the Studio keeps working until the backend catches up.
  const granted = Array.isArray(raw.studio_permissions) ? raw.studio_permissions : null;
  const rbac = granted !== null;
  const legacyStudio = Boolean(raw.can_use_studio ?? (raw.is_staff || raw.can_author));
  // Legacy Studio access meant staff (everything) or a writer (the blog).
  const permissions = isSuspended
    ? []
    : granted
      ? granted.filter((code): code is string => typeof code === "string")
      : legacyStudio
        ? legacyPermissions({ isStaff, canAuthor: true })
        : [];
  return {
    id: raw.id,
    name: displayNameFromProfile(raw),
    email: raw.email,
    phone: raw.phone,
    phoneVerified: raw.phone_verified,
    avatar: raw.avatar,
    // Default to false: an unknown flag must never open a privileged door.
    canUseStudio: rbac ? permissions.length > 0 && !isSuspended : legacyStudio && !isSuspended,
    isStaff,
    studioRole:
      raw.studio_role && typeof raw.studio_role.key === "string"
        ? { key: raw.studio_role.key, name: raw.studio_role.name || raw.studio_role.key }
        : null,
    permissions,
    isOwner: raw.is_owner === true && !isSuspended,
    isSuspended,
    pendingEmail: raw.pending_email ?? null,
    // An older backend omits it; assume a password so the form asks for it.
    hasPassword: raw.has_password ?? true,
    soldAccess: raw.sold_access === "terms" || raw.sold_access === "reconfirm" ? raw.sold_access : "ok",
  };
}

/**
 * The card without its generic "New" badge, for rails that mark today's
 * listings "New today" themselves: one "new" marker per card, not two.
 * Other badges (Price Drop, Exclusive …) are kept.
 */
export function withoutNewBadge<T extends { badge: { tone: string } | null }>(property: T): T {
  return property.badge?.tone === "new" ? { ...property, badge: null } : property;
}
