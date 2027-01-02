import type { BasementKind } from "@/lib/search/basement";
/**
 * UI-facing domain types.
 *
 * These mirror the shapes HomeAtlasUI renders (`HomeAtlasUI/src/data/index.ts`)
 * so components stay close to the reference design, while `lib/api/mappers.ts`
 * absorbs the translation from mls-v2's RESO field names.
 *
 * Every field that the backend may not supply is explicitly nullable — the UI
 * renders a real "—" or an unavailable state rather than a fabricated value.
 */

export type PropertyStatus = "active" | "sold" | "leased" | "other";

/** The reference's closed union, kept for filter chips and iconography. */
export const UI_PROPERTY_TYPES = [
  "Detached",
  "Semi-Detached",
  "Townhome",
  "Condo",
  "Luxury",
  "Rental",
  "Open Houses",
] as const;

export type UiPropertyType = (typeof UI_PROPERTY_TYPES)[number];

/**
 * Property types a search can filter by. "Rental" is a transaction
 * (`ListingQuery.transaction` / `tx=rent`). "Open Houses" is the open-house
 * flag (`openHouse=1` / `has_open_house=1`). "Luxury" is a homepage size
 * shortcut (≥3500 sq ft), not a structure type — not offered in filter chips.
 */
export const SEARCH_PROPERTY_TYPES = UI_PROPERTY_TYPES.filter(
  (
    type,
  ): type is Exclude<UiPropertyType, "Rental" | "Open Houses" | "Luxury"> =>
    type !== "Rental" && type !== "Open Houses" && type !== "Luxury",
);

/**
 * Backend `transaction_type` for unified listings search.
 * `precon` / `assignment` switch inventory_kind away from MLS.
 */
/** "all" = every MLS listing: for sale, for rent and sold (signed in). */
export type ListingTransaction = "all" | "sale" | "rent" | "sold" | "precon" | "assignment";

/** Which catalogue a filter/card row belongs to. */
export type InventoryKind = "mls" | "precon" | "assignment";

/** Backend `home_type` keys for Level 2 property type chips. */
export type HomeTypeKey =
  | "detached"
  | "semi"
  | "townhouse"
  | "condo"
  // Pre-construction only: the client's townhome kinds (each is also a "townhouse").
  | "freehold_townhouse"
  | "condo_townhouse"
  | "stacked_townhouse"
  // MLS only (sale / rent / sold); commercial shows only when picked.
  | "multiplex"
  | "land"
  | "commercial"
  // Listings no other type fits.
  | "other";

export interface PropertyBadge {
  label: string;
  tone:
    | "new"
    | "openHouse"
    | "livestream"
    | "priceDrop"
    | "sold"
    | "featured"
    | "exclusive"
    | "precon"
    | "assignment";
}

export interface PropertySummary {
  /**
   * Stable card id: MLS `listing_key`, or `precon-{id}` / `assignment-{id}`.
   * Detail routing uses `inventoryKind` + `entityId` / slug — not this alone.
   */
  id: string;
  /** Numeric entity id for precon/assignment detail routes; null for MLS. */
  entityId: number | null;
  /** Catalogue this row belongs to (from `inventory_kind`). */
  inventoryKind: InventoryKind;
  /** Precon CMS slug when present. */
  slug: string | null;
  /** Card title override (project / assignment name). */
  title: string | null;
  /** Precon sales stage key (`coming_soon`, …). */
  salesStage: string | null;
  /** Precon developer / assignment builder. */
  developerName: string | null;
  /** Assignment project name. */
  projectName: string | null;
  /** Assignment builder name. */
  builderName: string | null;
  address: string;
  /** city_region ?? subdivision_name — may be absent in the feed. */
  neighbourhood: string | null;
  /** city */
  community: string | null;
  price: number | null;
  /** True when price came from lease_amount rather than list_price. */
  isLease: boolean;
  beds: number | null;
  baths: number | null;
  /**
   * Beds as the listing states them: "3+2" (above + below grade) when the
   * feed splits them, else the total. Show this; `beds` is for sorting/filters.
   */
  bedsLabel?: string | null;
  /** Baths as one total ("4"), including half baths. Never "3+1". */
  bathsLabel?: string | null;
  /** Normalized display label, e.g. "Detached". Falls back to the raw RESO value. */
  type: string | null;
  /** Raw RESO `property_sub_type` for valuation / filters that need the feed value. */
  propertySubType: string | null;
  /** Matched UI type when the RESO value maps cleanly, else null. */
  uiType: UiPropertyType | null;
  /**
   * Numeric size for estimates / comparables / filters. When the feed only
   * gives a band (TRREB "1500-2000") this is the band floor — show
   * `sqftLabel` to people, and never derive a price per sq ft from it.
   */
  sqft: number | null;
  /** "1,500–2,000 sq ft" or "1,240 sq ft". */
  sqftLabel?: string | null;
  /** True when the size is a band, not a measurement. */
  sqftIsRange?: boolean;
  status: PropertyStatus;
  /** TRREB's own status ("Price Change", "Sold Conditional"); null for other boards. */
  boardStatus?: string | null;
  badge: PropertyBadge | null;
  /** From API `is_featured` — Featured badge also maps when true. */
  isFeatured: boolean;
  mls: string;
  image: string | null;
  photosCount: number;
  latitude: number | null;
  longitude: number | null;
  postalCode: string | null;
  yearBuilt: number | null;
  description: string | null;
  /** status_change_timestamp — a proxy for a sold date, not a true close date. */
  statusChangedAt: string | null;
  listedAt: string | null;
  /** close_price — the true sold price (G10). Null on anything not closed. */
  closePrice: number | null;
  /** close_date — the true close date (G3), preferred over statusChangedAt. */
  closeDate: string | null;
  /** This listing on REALTOR.ca; only listings from CREA's DDF® have one. */
  realtorUrl?: string | null;
  /**
   * API sold gate for anonymous users. When true (or when the client has no
   * session on a sold row), UI must not show close prices.
   */
  soldLocked: boolean;
  /** previous_list_price — drives the "Price Drop" badge (G7). */
  previousListPrice: number | null;
  priceChangedAt: string | null;
  /** next_open_house — drives the "Open House" / livestream badge (G6). */
  nextOpenHouse: {
    start: string;
    end: string | null;
    livestreamUrl: string | null;
  } | null;
  /** True when an upcoming open house has a livestream URL. */
  hasLivestream: boolean;
  /** Garage spaces; 0 is "no garage", null is not stated. */
  garageSpaces?: number | null;
  /** "49.2 x 101.7 ft" or "0.52 acres", when the board gives a lot size. */
  lotSizeLabel?: string | null;
  /** Listing office / brokerage when present on the row. */
  listingBrokerage?: string | null;
}

export interface PropertyRoom {
  name: string | null;
  level: string | null;
  /** Metric from API `dimensions_m` (or length×width m fallback). */
  dimensionsM: string | null;
  /** Imperial from API `dimensions_ft`. */
  dimensionsFt: string | null;
  /** Feed display string — last-resort fallback for either unit. */
  dimensionsDisplay: string | null;
  /** Notes from `room_description` (Laminate, Fireplace, …). */
  notes: string | null;
}

/** REALM washroom_info row — count / pieces / level. */
export interface PropertyWashroomInfo {
  count: number;
  pieces: string | null;
  level: string | null;
}

/** Detailed washroom room row (washrooms[] / rooms fallback). */
export interface PropertyWashroom {
  type: string | null;
  level: string | null;
  /** Pieces text from `room_description` (e.g. "4 Pc"). */
  description: string | null;
  dimensionsM: string | null;
  dimensionsFt: string | null;
  dimensionsDisplay: string | null;
}

export interface PropertyImage {
  url: string;
  category: string | null;
  isPreferred: boolean;
}

/** A label/value pair rendered in the detail page's spec tables. */
export interface PropertyFact {
  label: string;
  value: string;
  /** True when the feed sent nothing for this field; `value` is then "—". */
  missing?: boolean;
}

export interface PropertyDetail extends PropertySummary {
  images: PropertyImage[];
  rooms: PropertyRoom[];
  unitNumber: string | null;
  stateOrProvince: string | null;
  lotFrontage: number | null;
  lotDepth: string | null;
  lotSizeDimensions: string | null;
  parkingTotal: number | null;
  /** "3+1" when the feed splits above- and below-grade bedrooms. */
  bedsLabel: string | null;
  garageSpaces: number | null;
  taxAnnualAmount: number | null;
  associationFee: number | null;
  associationFeeFrequency: string | null;
  associationFeeIncludes: string | null;
  style: string | null;
  level: string | null;
  locker: boolean | null;
  basement: string | null;
  kitchens: number | null;
  daysOnMarket: number | null;
  sqftAboveGrade: number | null;
  familyRoom: boolean | null;
  /** Stories / floors from the feed. */
  stories: number | null;
  /** Ownership title (Freehold, Condo/Strata, …). */
  ownership: string | null;
  /** Age in years when year built is known. */
  propertyAge: number | null;
  potlMonthlyFees: number | null;
  rentalItems: string | null;
  /** Direction the lot faces (North, South, …). */
  frontingOn: string | null;
  exterior: string | null;
  laundryLevel: string | null;
  /** "Yes", "Yes (2)", "No", or null when the feed doesn't say. */
  fireplace: string | null;
  pool: string | null;
  /** Inclusion chips (appliances / listed inclusions) — separate from Features. */
  inclusionsList: string[];
  /** Raw inclusions sentence when the feed sends prose instead of a list. */
  inclusionsText: string | null;
  /** Prefer washroom_info[] (count / pieces / level). */
  washroomInfo: PropertyWashroomInfo[];
  /** Detailed washroom rows from washrooms[] / rooms fallback. */
  washrooms: PropertyWashroom[];
  bathroomsTotal: number | null;
  bathroomsPartial: number | null;
  bathroomsFull: number | null;
  /** Feature chips from features[] / interior_features_list — not appliances. */
  features: string[];
  /**
   * Listing Details groups. Each group is two columns so Overview / More
   * details can keep the mockup’s left/right field order when rows are sparse.
   */
  factGroups: Array<{
    title: string;
    left: PropertyFact[];
    right: PropertyFact[];
    /** Fields with a value from left+right (missing rows left out). */
    facts: PropertyFact[];
  }>;
  /** http(s) virtual-tour link from the feed. Absent when the listing has none. */
  virtualTourUrl: string | null;
  /** The listing's REALTOR.ca page (DDF `ListingURL`), for attribution. Null once sold. */
  realtorUrl?: string | null;
  /** CREA sent this home's details, so its notice stays on the page even once sold. */
  creaContent?: boolean;
}

export interface CommunitySummary {
  id: string;
  name: string;
  listingCount: number | null;
  averagePrice: number | null;
  medianPrice: number | null;
  image: string | null;
}

export interface PropertyTypeFacet {
  value: string;
  label: string;
  count: number;
  uiType: UiPropertyType | null;
}

/** A Studio role as the profile and staff APIs reference it. */
export interface StudioRoleRef {
  key: string;
  name: string;
}

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  phoneVerified: boolean;
  avatar: string | null;
  /**
   * True when this user may open the Studio: they hold at least one Studio
   * permission and are not suspended.
   */
  canUseStudio: boolean;
  /**
   * Legacy Django `is_staff`. Every Studio member has it once RBAC is live;
   * gate Studio screens on `permissions` (lib/auth/permissions.ts) instead.
   */
  isStaff: boolean;
  /** The Studio role (`owner`, `manager`, `marketing`…), or null for customers. */
  studioRole: StudioRoleRef | null;
  /** Effective Studio permission codes (`"precon.publish"`), sorted. */
  permissions: string[];
  /** Owner: every permission, plus roles, overrides and suspensions. */
  isOwner: boolean;
  /** Suspended accounts hold no permissions and cannot sign in. */
  isSuspended: boolean;
  /** New email waiting to be confirmed; `email` stays in use until then. */
  pendingEmail: string | null;
  /** False for Google / Facebook accounts that never set a password. */
  hasPassword: boolean;
  /**
   * What stands between this account and sold data: "terms" (accept the Terms
   * of Use) or "reconfirm" (90 days passed). Undefined counts as "ok".
   */
  soldAccess?: "ok" | "terms" | "reconfirm";
}

/** Normalized list envelope used by every paginated view. */
export interface Paginated<T> {
  items: T[];
  total: number;
  nextOffset: number | null;
  previousOffset: number | null;
}

export interface ListingQuery {
  search?: string;
  city?: string;
  /** Search area key (lib/constants/areas.ts): several communities at once. A `city` narrows it. */
  area?: string;
  status?: string;
  /**
   * For sale (default), For rent, Sold, Preconstruction, or Assignments.
   * Sent as `transaction_type`. Rent moves price filters onto monthly lease;
   * Sold selects closed MLS listings; precon/assignment switch inventory.
   */
  transaction?: ListingTransaction;
  /** Precon `sales_stage` filter. */
  salesStage?: string;
  /** Precon `exclude_stage` filter. */
  excludeStage?: string;
  /** Precon `neighbourhood` filter. */
  neighbourhood?: string;
  /** Precon developer name contains-filter. */
  developerName?: string;
  /** Assignment `builder_name` filter. */
  builderName?: string;
  /** Assignment linked `precon_property` id. */
  preconPropertyId?: number;
  /** Precon / assignment expected occupancy year range. */
  occupancyYearMin?: number;
  occupancyYearMax?: number;
  /** Assignment parking / locker toggles (`has_parking=1`, `has_locker=1`). */
  hasParking?: boolean;
  hasLocker?: boolean;
  /** Lot size range (`lot_size_min` / `lot_size_max`). */
  lotSizeMin?: number;
  lotSizeMax?: number;
  type?: string;
  /**
   * Backend home_type values for multi-select chip filtering:
   * detached | semi | townhouse | condo.
   */
  homeTypes?: string[];
  priceMin?: number;
  priceMax?: number;
  /** Minimum main (above-grade) bedrooms: the 3 in 3+1 (MLS). URL `bedrooms`. */
  bedsMin?: number;
  /** Minimum extra below-grade bedrooms: the 1 in 3+1 (MLS). URL `beds_plus`. */
  bedsPlusMin?: number;
  bathsMin?: number;
  /** Sold in the last N days (`sold_within_days`) — sold transaction only. */
  soldWithinDays?: number;
  /** Sold (closed) on or after this YYYY-MM-DD day — sold transaction only. URL `sold_from`. */
  soldFrom?: string;
  /** Sold (closed) on or before this YYYY-MM-DD day — sold transaction only. URL `sold_to`. */
  soldTo?: string;
  sqftMin?: number;
  sqftMax?: number;
  yearBuiltMin?: number;
  yearBuiltMax?: number;
  /** Maximum floors (backend `stories_max`). URL `floorsMax`. */
  storiesMax?: number;
  /** Monthly maintenance fee range. URL `feeMin` / `feeMax`. */
  feeMin?: number;
  feeMax?: number;
  /** First listed on or after this YYYY-MM-DD date. URL `listedSince`. */
  listedSince?: string;
  /** Minimum garage spaces (backend `garages_min`). */
  garagesMin?: number;
  /** Minimum floors / stories (backend `stories_min`). Precon / assignment. */
  storiesMin?: number;
  /**
   * MLS houses: storey types picked (URL `storeys=2,1.5`): "1" (bungalow),
   * "1.5", "2", "2.5", "3+", "split".
   */
  storeys?: string[];
  /** MLS condos: floor the unit is on (URL `unit_floor=21-30,ph`). */
  unitFloors?: string[];
  /** MLS multiplex unit counts: "2", "3", "4", "5+". */
  units?: string[];
  /** MLS land lot size buckets in acres: "0-1", "1-5", "5-10", "10-50", "50+". */
  lotAcres?: string[];
  /**
   * Basement kinds picked, any of which matches. URL
   * `basement=finished,walkout` (yes|finished|unfinished|apartment|walkout|none).
   */
  basement?: BasementKind[];
  /**
   * Raw feed `property_sub_type` values, passed straight to the backend's
   * repeatable filter. Distinct from `type`, which is a canonical UI label
   * matched client-side — see lib/api/properties.ts.
   */
  propertySubTypes?: string[];
  /**
   * Description keywords, OR'ed ("power of sale"). URL `keywords`, comma
   * separated. Forces a strict (no-fallback) search.
   */
  keywords?: string[];
  /** Feed `structure_type`, e.g. "House". URL `building`. Strict search. */
  buildingType?: string;
  /** Feed `common_interest`, e.g. "Freehold". URL `ownership`. Strict search. */
  ownership?: string;
  sort?: ListingSort;
  limit?: number;
  offset?: number;
  hasLease?: boolean;
  bounds?: { latMin: number; latMax: number; lngMin: number; lngMax: number };
  /** Drawn map area, open ring. URL `poly=lat,lng;…` (lib/map/polygon.ts). */
  polygon?: Array<{ lat: number; lng: number }>;
  /**
   * Display-only label when `polygon` came from a school search.
   * URL `school`. Never sent to the listings backend.
   */
  schoolLabel?: string;
  /** Radius (km) for proximity circle searches. URL `schoolKm`. Display only. */
  schoolKm?: number;
  /**
   * True when `polygon` is a board catchment ring (not a proximity circle).
   * URL `schoolBoundary=1`. Display only.
   */
  schoolBoundary?: boolean;
  /** Normalised compact codes — FSAs ("L7A") and/or full codes ("L7A3K9"). */
  postalCodes?: string[];
  /** Only listings with an upcoming open house (today onwards). */
  openHouse?: boolean;
  /**
   * Only listings with an upcoming open house that has a livestream URL.
   * Backend `has_livestream=1` (alias `livestream=1`). Wins over `openHouse`
   * when both are sent.
   */
  livestream?: boolean;
  /**
   * AI search's soft preferences ("near subway, big backyard"). URL `ai`.
   * Never filters: with the "relevance" sort the backend ranks the filtered
   * results by listing-description similarity to it.
   */
  semantic?: string;
  /**
   * Presentation only (grid is the default). Carried on the query so links
   * built from it — pagination, status tabs — keep the chosen view; it is
   * never sent to the backend.
   */
  view?: "list";
}

export type ListingSort =
  | "relevance"
  | "newest"
  | "price-asc"
  | "price-desc"
  | "beds-desc"
  | "sqft-desc";

export const LISTING_SORTS: Array<{ value: ListingSort; label: string }> = [
  { value: "newest", label: "Newest" },
  { value: "price-asc", label: "Price: Low to High" },
  { value: "price-desc", label: "Price: High to Low" },
  { value: "beds-desc", label: "Most Bedrooms" },
  { value: "sqft-desc", label: "Largest Area" },
];

/** Offered only while an AI search's preferences (`ai`) are applied. */
export const RELEVANCE_SORT: { value: ListingSort; label: string } = {
  value: "relevance",
  label: "Best match",
};

export interface FacetBucket {
  value: string;
  count: number;
}

export interface FacetRange {
  min: number | null;
  max: number | null;
}

/** `properties/facets/?transaction_type=precon|assignment` (v4 inventory facets). */
export interface TransactionFacets {
  total: number;
  propertyTypes: Partial<Record<HomeTypeKey, number>>;
  salesStages: FacetBucket[];
  cities: FacetBucket[];
  neighbourhoods: FacetBucket[];
  developers: FacetBucket[];
  builders: FacetBucket[];
  occupancyYears: FacetBucket[];
  ownershipTypes: FacetBucket[];
  ranges: {
    price: FacetRange | null;
    bedrooms: FacetRange | null;
    bathrooms: FacetRange | null;
    area: FacetRange | null;
    lotSize: FacetRange | null;
    stories: FacetRange | null;
    maintenanceFee: FacetRange | null;
  };
  /** Schema filter ids with data in this inventory; null on legacy responses. */
  availableFields: string[] | null;
}

/** `properties/facets/` — counts for the current filter set (API_GAPS G2). */
export interface PropertyFacets {
  status: Record<string, number>;
  /** Counts per status tab ("active" / "sold" / "de-listed"); null on older backends. */
  statusGroup: Partial<Record<"active" | "sold" | "de-listed", number>> | null;
  propertySubType: Record<string, number>;
  priceBuckets: Array<{ min: number; max: number | null; count: number }>;
  /** Listings with an upcoming open house; null when the backend omits it. */
  openHouse?: number | null;
  /** Listings with an upcoming livestream open house; null when omitted. */
  livestream?: number | null;
}

/** One city row from `catalog-stats/bulk/` (API_GAPS G4). */
export interface CityCatalogStat {
  city: string;
  activeCount: number;
  medianListPrice: number | null;
  /** Mean asking price of active listings; null on older backends. */
  meanListPrice: number | null;
  /**
   * Closed sales in the last 90 days (AMPRE). Null when sold data was not
   * fetched or the upstream failed, which is different from 0 sales.
   */
  soldCount90d: number | null;
  avgSoldPrice90d: number | null;
  medianSoldPrice90d: number | null;
  /** Active rentals (the "For rent" tab); only the Communities report sends it. */
  rentCount?: number | null;
  /** Average monthly rent of those rentals. */
  avgRent?: number | null;
}

/** `stats/platform/` — the only sourced figures we may quote (API_GAPS G13). */
export interface PlatformStats {
  registeredUsers: number;
  activeListings: number;
  inquiriesLast30d: number;
  generatedAt: string | null;
}
