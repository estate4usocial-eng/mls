/**
 * Parsers for the pre-con detail payload's `meta` dictionary.
 *
 * `meta` is free-form key/value text written by the Django admin and the
 * WordPress importer (keys documented in mls-v2 `mls/admin.py`). None of it is
 * validated on write, so every parser here treats its input as untrusted: a
 * malformed JSON blob or a wrong-shaped item yields an empty list, never a
 * thrown error that would take the whole page down.
 *
 * Ported from mls-v2 `precon-listings/[id]/page.tsx`, loosened where the old
 * type guards dropped a whole row for one numeric field (e.g. a home
 * collection whose `bedrooms` was written as 3 rather than "3").
 */

export type PreconMeta = Record<string, string>;

export interface DepositInstallment {
  milestone: string;
  /** When it is due, e.g. "30 days" (the client's form). */
  timing: string | null;
  amount: string | null;
  percentage: string | null;
}

export interface DepositPlan {
  title: string;
  installments: DepositInstallment[];
}

export interface NearbyPlace {
  name: string;
  category: string | null;
  travelTime: string | null;
}

export interface LabelValue {
  label: string;
  value: string;
}

export interface HomeCollection {
  name: string;
  homeType: string | null;
  bedrooms: string | null;
  bathrooms: string | null;
  area: string | null;
  startingPrice: string | null;
  priceNotes: string | null;
  closing: string | null;
  ownership: string | null;
  lotSize: string | null;
  garage: string | null;
  parking: string | null;
  stories: string | null;
  basement: string | null;
  locker: string | null;
  maintenanceFee: string | null;
  signingAmount: string | null;
  notes: string | null;
  incentives: string[];
  keyFeatures: string[];
  /** Title of this type's gated floor plan, when it has one. */
  floorPlan: string | null;
}

export interface PreconDocuments {
  floorPlan: boolean;
  priceList: boolean;
  brochure: boolean;
}

/**
 * One labelled document from the client form's "Documents & files" (no URL:
 * each is released through `document-intent/` by its `index`).
 */
export interface PreconDocumentEntry {
  index: number;
  group: "plans" | "finishes";
  label: string;
  /** A home type's name, or null for the whole project. */
  homeType: string | null;
  kind: "pdf" | "image" | "file";
}

export function parseDocumentEntries(raw: unknown): PreconDocumentEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item): PreconDocumentEntry | null => {
      const row = record(item);
      const index = row && typeof row.index === "number" && Number.isInteger(row.index) ? row.index : null;
      if (!row || index === null || index < 0) return null;
      return {
        index,
        group: row.group === "finishes" ? "finishes" : "plans",
        label: text(row.label) ?? `Document ${index + 1}`,
        homeType: text(row.home_type),
        kind: row.kind === "pdf" || row.kind === "image" ? row.kind : "file",
      };
    })
    .filter((row): row is PreconDocumentEntry => row !== null);
}

/** "Parks & Trails — Nearby green spaces" → title + description (the client form's format). */
export function splitHighlight(value: string): { title: string; description: string | null } {
  const match = /^(.+?)\s+[—–-]\s+(.+)$/.exec(value) ?? /^([^:]{2,60}):\s+(.+)$/.exec(value);
  return match ? { title: match[1].trim(), description: match[2].trim() } : { title: value.trim(), description: null };
}

export interface PreconAttachment {
  url: string;
  title: string | null;
  mimeType: string | null;
}

/* -------------------------------------------------------------------------- */
/* Primitives                                                                  */
/* -------------------------------------------------------------------------- */

/** Coerces the raw `meta` object to string values; anything else becomes {}. */
export function toMeta(raw: unknown): PreconMeta {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const meta: PreconMeta = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === "string") meta[key] = value;
    else if (typeof value === "number" && Number.isFinite(value)) meta[key] = String(value);
  }
  return meta;
}

/** Trimmed text, or null when empty / not text-like. */
export function text(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed || null;
}

/** JSON array from a meta string; malformed or non-array JSON yields []. */
export function parseJsonArray(value: string | null | undefined): unknown[] {
  if (!value?.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function record(item: unknown): Record<string, unknown> | null {
  return item && typeof item === "object" && !Array.isArray(item)
    ? (item as Record<string, unknown>)
    : null;
}

function unique(items: string[]): string[] {
  return Array.from(new Set(items));
}

/** Delimited meta list (`incentives` uses "|", `property_types` ","), deduped. */
export function splitList(value: string | null | undefined, separator: string | RegExp): string[] {
  if (!value) return [];
  return unique(
    value
      .split(separator)
      .map((item) => item.trim())
      .filter(Boolean),
  );
}

/** A `*_json` string array. */
export function parseStringList(value: string | null | undefined): string[] {
  return unique(
    parseJsonArray(value)
      .map((item) => text(item))
      .filter((item): item is string => item !== null),
  );
}

/* -------------------------------------------------------------------------- */
/* Structured lists                                                            */
/* -------------------------------------------------------------------------- */

const PERCENT_ONLY = /^\d+(?:\.\d+)?\s*%$/;

function installment(item: unknown): DepositInstallment | null {
  const row = record(item);
  if (!row) return null;
  const milestone = text(row.milestone) ?? text(row.label) ?? text(row.due);
  if (!milestone) return null;
  let amount = text(row.amount);
  let percentage = text(row.percentage) ?? text(row.percent);
  // Authors often put "5%" in `amount`; show it in the % column instead.
  if (amount && !percentage && PERCENT_ONLY.test(amount)) {
    percentage = amount;
    amount = null;
  }
  if (percentage && /^\d+(?:\.\d+)?$/.test(percentage)) percentage = `${percentage}%`;
  return { milestone, timing: text(row.timing), amount, percentage };
}

/**
 * `deposit_plans_json` → plans. Falls back to `deposit_structure` (steps split
 * on ";") as a single untitled plan when the JSON is missing or unusable.
 */
export function parseDepositPlans(
  json: string | null | undefined,
  fallbackStructure?: string | null,
): DepositPlan[] {
  const plans = parseJsonArray(json)
    .map((item, index): DepositPlan | null => {
      const row = record(item);
      if (!row || !Array.isArray(row.installments)) return null;
      const installments = row.installments
        .map(installment)
        .filter((step): step is DepositInstallment => step !== null);
      if (installments.length === 0) return null;
      return { title: text(row.title) ?? `Deposit plan ${index + 1}`, installments };
    })
    .filter((plan): plan is DepositPlan => plan !== null);

  if (plans.length > 0) return plans;

  const steps = splitList(fallbackStructure, ";");
  if (steps.length === 0) return [];
  return [
    {
      title: "Deposit structure",
      installments: steps.map((step) => ({ milestone: step, timing: null, amount: null, percentage: null })),
    },
  ];
}

export function parseNearbyPlaces(value: string | null | undefined): NearbyPlace[] {
  return parseJsonArray(value)
    .map((item): NearbyPlace | null => {
      const row = record(item);
      const name = row ? text(row.name) : null;
      if (!row || !name) return null;
      return {
        name,
        category: text(row.category),
        travelTime: text(row.travel_time) ?? text(row.travelTime),
      };
    })
    .filter((place): place is NearbyPlace => place !== null);
}

export function parseLabelValues(value: string | null | undefined): LabelValue[] {
  return parseJsonArray(value)
    .map((item): LabelValue | null => {
      const row = record(item);
      const label = row ? text(row.label) : null;
      const val = row ? text(row.value) : null;
      return label && val ? { label, value: val } : null;
    })
    .filter((row): row is LabelValue => row !== null);
}

/** "3" / "3"+"5" → "3" / "3–5" (with an optional unit). */
function span(low: unknown, high: unknown, unit = ""): string | null {
  const a = text(low);
  const b = text(high);
  if (!a && !b) return null;
  if (a && b && a !== b) return `${a}–${b}${unit}`;
  return `${a ?? b}${unit}`;
}

/** Beds/baths as entered in the Studio form: "3–4", or one value when only one is set. */
function bedBathRange(low: unknown, high: unknown, fallback?: unknown): string | null {
  return span(low, high) ?? text(fallback);
}

function listOf(value: unknown): string[] {
  return Array.isArray(value)
    ? unique(value.map((item) => text(item)).filter((item): item is string => item !== null))
    : [];
}

export function parseHomeCollections(value: string | null | undefined): HomeCollection[] {
  return parseJsonArray(value)
    .map((item): HomeCollection | null => {
      const row = record(item);
      const name = row ? text(row.name) : null;
      if (!row || !name) return null;
      return {
        name,
        homeType: text(row.home_type),
        bedrooms: bedBathRange(row.bedrooms_min, row.bedrooms_max, row.bedrooms),
        bathrooms: bedBathRange(row.bathrooms_min, row.bathrooms_max, row.bathrooms),
        area: span(row.area_min, row.area_max, " sq ft") ?? text(row.area),
        startingPrice: text(row.starting_price),
        priceNotes: text(row.price_notes),
        closing: text(row.closing),
        ownership: text(row.ownership),
        lotSize: text(row.lot_size),
        garage: text(row.garage),
        parking: text(row.parking),
        stories: text(row.stories),
        basement: text(row.basement),
        locker: text(row.locker),
        maintenanceFee: text(row.maintenance_fee),
        signingAmount: text(row.signing_amount),
        notes: text(row.notes),
        incentives: listOf(row.incentives),
        keyFeatures: listOf(row.key_features),
        floorPlan: text(row.floor_plan),
      };
    })
    .filter((row): row is HomeCollection => row !== null);
}

/* -------------------------------------------------------------------------- */
/* Formatting                                                                  */
/* -------------------------------------------------------------------------- */

function formatAmount(value: string | number | null | undefined): string | null {
  if (value === null || value === undefined || value === "") return null;
  const number = typeof value === "number" ? value : Number(String(value).replace(/,/g, ""));
  if (!Number.isFinite(number)) return text(value);
  return number.toLocaleString("en-CA", { maximumFractionDigits: 1 });
}

/** "1–3" from min/max meta, else the single fallback column, else null. */
export function formatRange(
  minimum: string | null | undefined,
  maximum: string | null | undefined,
  fallback?: string | number | null,
): string | null {
  const min = formatAmount(minimum);
  const max = formatAmount(maximum);
  if (min && max) return min === max ? min : `${min}–${max}`;
  return min ?? max ?? formatAmount(fallback);
}

/**
 * The WordPress body repeats, as headings, sections the page renders from
 * structured meta. Keep only the prose before the first such heading so the
 * deposit table and incentives are not shown twice.
 */
export function getOverviewHtml(body: string | null | undefined): string {
  if (!body?.trim()) return "";
  const match =
    /<h[2-6][^>]*>\s*(Project Highlights|Deposit Structure|Purchaser Incentives|Location and Amenities)/i.exec(
      body,
    );
  if (!match || match.index <= 0) return body;
  return body.slice(0, match.index).trim();
}

/* -------------------------------------------------------------------------- */
/* Attachments                                                                 */
/* -------------------------------------------------------------------------- */

const IMAGE_EXTENSION = /\.(jpe?g|png|webp|gif|avif)$/i;

/**
 * Images feed the gallery; everything else (PDFs, spreadsheets) is a document.
 * A PDF handed to next/image fails the optimiser and renders a broken tile.
 */
export function splitAttachments(raw: unknown): {
  images: string[];
  documents: PreconAttachment[];
} {
  const images: string[] = [];
  const documents: PreconAttachment[] = [];
  if (!Array.isArray(raw)) return { images, documents };

  for (const item of raw) {
    const row = record(item);
    if (!row) continue;
    const url = text(row.url) ?? text(row.source_url);
    if (!url) continue;
    const mimeType = text(row.mime_type)?.toLowerCase() ?? null;
    const isImage = mimeType
      ? mimeType.startsWith("image/")
      : IMAGE_EXTENSION.test(url.split("?")[0]);
    if (isImage) images.push(url);
    else documents.push({ url, title: text(row.title), mimeType });
  }
  return { images: unique(images), documents };
}

/* -------------------------------------------------------------------------- */
/* Whole-meta mapping                                                          */
/* -------------------------------------------------------------------------- */

export interface PreconMetaFields {
  occupancy: string | null;
  province: string | null;
  postalCode: string | null;
  /** The form's "Last updated" date (YYYY-MM-DD), when set. */
  lastUpdated: string | null;
  priceDisplay: string | null;
  bedroomRange: string | null;
  bathroomRange: string | null;
  areaRange: string | null;
  areaUnit: string;
  garageCount: string | null;
  /** Project-wide lot size as typed in Studio ("40 x 110 ft"). */
  lotSizeText: string | null;
  propertyTypes: string[];
  propertyStyle: string | null;
  city: string | null;
  neighbourhood: string | null;
  ownershipType: string | null;
  stories: string | null;
  basement: string | null;
  maintenanceFees: string | null;
  signingAmount: string | null;
  location: string | null;
  depositTotal: string | null;
  incentives: string[];
  /** Project-wide key features (Studio section 06 “All home types”). */
  keyFeatures: string[];
  amenities: string[];
  depositPlans: DepositPlan[];
  communityHighlights: string[];
  interiorFeatures: string[];
  exteriorFeatures: string[];
  nearbyPlaces: NearbyPlace[];
  buyerInformation: LabelValue[];
  homeCollections: HomeCollection[];
  purchaseNotes: string[];
  seoTitle: string | null;
  seoDescription: string | null;
}

/** Studio overview ranges store the low end on the numeric column and the high
 * end in `*_max` meta (not `*_min`). Prefer an explicit min meta when present. */
function rangeLow(
  minMeta: string | null | undefined,
  column: number | null | undefined,
): string | null {
  return text(minMeta) ?? (column === null || column === undefined ? null : String(column));
}

/**
 * Typed view of `meta`. Column values (`bedrooms`, `area`, `garages`) are the
 * low end of the overview range when `*_min` meta is absent.
 *
 * Deliberately ignored: `project_status`, `sales_status`, `construction_status`,
 * `listing_badge`, `availability_label` — the WP importer fills them with demo
 * placeholders, not real data.
 */
export function parsePreconMeta(
  meta: PreconMeta,
  columns: { bedrooms?: number | null; bathrooms?: number | null; area?: number | null; garages?: number | null } = {},
): PreconMetaFields {
  const city = text(meta.city);
  const neighbourhood = text(meta.neighbourhood) ?? text(meta.community);
  const location =
    text(meta.location_display) ??
    ([neighbourhood, city, text(meta.province)].filter(Boolean).join(", ") || null);
  const depositTotal = text(meta.deposit_total_percentage);
  const closingMin = text(meta.closing_min);
  const closingMax = text(meta.closing_max);
  const closing =
    closingMin && closingMax && closingMin !== closingMax ? `${closingMin}–${closingMax}` : (closingMin ?? closingMax);
  const lastUpdated = text(meta.last_updated);

  return {
    occupancy: closing ?? text(meta.occupancy_year) ?? text(meta.estimated_completion),
    province: text(meta.province),
    postalCode: text(meta.postal_code),
    lastUpdated: lastUpdated && /^\d{4}-\d{2}-\d{2}$/.test(lastUpdated) ? lastUpdated : null,
    priceDisplay: text(meta.price_display),
    // The detail page shows the overview exactly as typed in Studio
    // (`*_text`, "3-5"); projects saved before that was kept rebuild it from
    // the numbers ("3–5"). Cards show only the maximum (lib/api/mappers.ts).
    bedroomRange:
      text(meta.bedrooms_text) ?? formatRange(rangeLow(meta.bedrooms_min, columns.bedrooms), meta.bedrooms_max),
    bathroomRange:
      text(meta.bathrooms_text) ?? formatRange(rangeLow(meta.bathrooms_min, columns.bathrooms), meta.bathrooms_max),
    areaRange: text(meta.area_text) ?? formatRange(rangeLow(meta.area_min, columns.area), meta.area_max),
    areaUnit: text(meta.area_unit) ?? "sq ft",
    garageCount:
      text(meta.garages_text) ??
      formatRange(rangeLow(text(meta.garage_count) ?? meta.garages_min, columns.garages), meta.garages_max),
    lotSizeText: text(meta.lot_size_text),
    propertyTypes: splitList(meta.property_types, ","),
    propertyStyle: text(meta.property_style),
    city,
    neighbourhood,
    ownershipType: text(meta.ownership_type),
    stories: text(meta.stories),
    basement: text(meta.basement),
    maintenanceFees: text(meta.maintenance_fees),
    signingAmount: text(meta.signing_amount),
    location,
    depositTotal:
      depositTotal && /^\d+(?:\.\d+)?$/.test(depositTotal) ? `${depositTotal}%` : depositTotal,
    incentives: splitList(meta.incentives, "|"),
    keyFeatures: splitList(meta.key_features, "|"),
    amenities: splitList(meta.amenities, "|"),
    depositPlans: parseDepositPlans(meta.deposit_plans_json, meta.deposit_structure),
    communityHighlights: parseStringList(meta.community_highlights_json),
    interiorFeatures: parseStringList(meta.interior_features_json),
    exteriorFeatures: parseStringList(meta.exterior_features_json),
    nearbyPlaces: parseNearbyPlaces(meta.nearby_places_json),
    buyerInformation: parseLabelValues(meta.buyer_information_json),
    homeCollections: parseHomeCollections(meta.home_collections_json),
    purchaseNotes: parseStringList(meta.purchase_notes_json),
    seoTitle: text(meta.seo_title),
    seoDescription: text(meta.seo_description),
  };
}

/**
 * Document availability. Prefers the backend's `has_*` flags (the URLs are
 * stripped from `meta` once those exist); an older backend still sends the
 * meta URLs, so their presence is the fallback signal.
 */
export function parseDocuments(
  raw: { has_floor_plan?: unknown; has_price_list?: unknown; has_brochure?: unknown },
  meta: PreconMeta,
): PreconDocuments {
  const flag = (value: unknown, metaKey: string) =>
    typeof value === "boolean" ? value : Boolean(text(meta[metaKey]));
  return {
    floorPlan: flag(raw.has_floor_plan, "floor_plan_url"),
    priceList: flag(raw.has_price_list, "price_list_url"),
    brochure: flag(raw.has_brochure, "brochure_url"),
  };
}

/**
 * Chronological key for a deposit schedule row label. Order:
 * signing / offer → firming / "balance to …" (no day count) → ascending
 * day counts → other → occupancy / closing.
 */
export function depositScheduleSortKey(label: string): [number, number] {
  const text = label.toLowerCase();
  const days = text.match(/(\d+)\s*days?/);
  // Day-tied rows keep their day order even when the label starts with "Balance to".
  if (days) return [2, Number(days[1])];
  if (/\b(sign(ing)?|with offer|on offer|upon offer|immediate)\b/.test(text)) return [0, 0];
  // "Balance to 2.5% on firming" sits just under On Signing.
  if (/\b(firming|balance\s+to)\b/.test(text)) return [1, 0];
  if (/\b(occupancy|closing|possession|completion|final)\b/.test(text)) return [4, 0];
  return [3, 0];
}

export function compareDepositScheduleLabels(a: string, b: string): number {
  const [ag, av] = depositScheduleSortKey(a);
  const [bg, bv] = depositScheduleSortKey(b);
  return ag - bg || av - bv || a.localeCompare(b);
}

/**
 * Incentives / key features grouped by home type for the public page.
 * Identical lists on every type show once; project-wide items not repeated on
 * a type come first under "All homes".
 */
export function groupByHomeType(
  projectItems: string[],
  types: HomeCollection[],
  pick: (type: HomeCollection) => string[],
): Array<{ heading?: string; items: string[] }> {
  const typed = types.filter((type) => pick(type).length > 0);
  if (typed.length === 0) return [{ items: projectItems }];
  const key = (items: string[]) => items.join("\u0000");
  const same = typed.length === types.length && typed.every((type) => key(pick(type)) === key(pick(typed[0])));
  const covered = new Set(typed.flatMap(pick));
  const rest = projectItems.filter((item) => !covered.has(item));
  const groups = same
    ? [{ heading: "All home types", items: pick(typed[0]) }]
    : typed.map((type) => ({ heading: type.name, items: pick(type) }));
  return rest.length ? [{ heading: "All homes", items: rest }, ...groups] : groups;
}
