/**
 * Staff Studio (scope #2d): pre-con project editing and listing-submission
 * review, over mls-v2's `/api/mls/studio/*`. Staff-only on both sides; like
 * `lib/api/studio.ts`, every call takes an explicit token because these run
 * server-side inside the `/api/studio/*` proxy routes.
 */

import { apiFetch, type RequestOptions } from "@/lib/api/client";
import { PRECON_OWNERSHIP_VALUES, PRECON_SALES_STAGES, type PreconSalesStage } from "@/lib/precon/stages";
import { toNumber } from "@/lib/utils/format";

const STUDIO = "/api/mls/studio";

export interface Page<T> {
  count: number;
  next: boolean;
  items: T[];
}

interface RawPage<T> {
  count?: number;
  next?: string | null;
  results?: T[];
}

const text = (value: unknown): string => (typeof value === "string" ? value : "");
const orNull = (value: unknown): string | null => text(value).trim() || null;

/* -------------------------------------------------------------------------- */
/* Pre-con projects                                                            */
/* -------------------------------------------------------------------------- */

/** Content statuses the editor offers. "publish" is the only public one. */
export const PRECON_STATUSES = [
  { value: "draft", label: "Draft" },
  { value: "publish", label: "Published" },
  { value: "private", label: "Private" },
  { value: "archived", label: "Archived" },
] as const;
export type PreconStatus = (typeof PRECON_STATUSES)[number]["value"];

export const SALES_STAGES: ReadonlyArray<{ value: PreconSalesStage; label: string }> = PRECON_SALES_STAGES;

/**
 * Meta keys the form edits as named fields. Keys are the ones the public page
 * already reads (see `lib/precon/parse.ts`); every other key is shown in the
 * editor's "Other details" list so imported data is never dropped.
 *
 * Location keys sit after Address in the Location panel. Ownership comes
 * before home types; stories after home types — matching the console field order.
 */
export const PRECON_LOCATION_META_FIELDS = [
  { key: "city", label: "City", hint: "Written after the street address" },
  { key: "neighbourhood", label: "Neighbourhood / Community", hint: "Community or district name" },
  { key: "location_display", label: "Location shown to visitors", hint: "Optional, e.g. Vaughan Metropolitan Centre" },
] as const;

export const PRECON_OWNERSHIP_OPTIONS = [...PRECON_OWNERSHIP_VALUES, "Other"] as const;

export const PRECON_BASEMENT_OPTIONS = [
  "Finished",
  "Unfinished",
  "Walk-out",
  "None",
  "TBD",
] as const;

export const PRECON_META_FIELDS = [
  { key: "ownership_type", label: "Ownership type", hint: "Freehold, condominium, or other applicable structure" },
  { key: "property_types", label: "Home types", hint: "Comma-separated, e.g. Townhomes, Detached" },
  { key: "stories", label: "Stories", hint: "e.g. 2, 3, or 2–3" },
  { key: "basement", label: "Basement", hint: "Finished, unfinished, walk-out, none" },
  { key: "maintenance_fees", label: "Maintenance fees", hint: "Where applicable, e.g. $450/mo" },
  { key: "signing_amount", label: "Signing amount", hint: "Amount due on signing, e.g. $5,000" },
  { key: "occupancy_year", label: "Estimated occupancy / completion", hint: "Occupancy year, e.g. 2028" },
  { key: "price_display", label: "Price shown to visitors", hint: "e.g. From $699,900" },
  { key: "deposit_structure", label: "Deposit structure", hint: "Steps separated with ; e.g. $10K on signing;$10K in 30 days", multiline: true },
  { key: "incentives", label: "Incentives", hint: "Separated with | e.g. $10,000 décor credit|Free assignment", multiline: true },
  { key: "key_features", label: "Key features", hint: "Separated with | e.g. Modern architecture|Premium finishes", multiline: true },
  { key: "amenities", label: "Amenities", hint: "Separated with | e.g. Parks nearby|Minutes to GO", multiline: true },
  { key: "seo_title", label: "SEO title", hint: "Browser tab and search result title" },
] as const;

/** Gated documents: released only to signed-in, phone-verified visitors. */
export const PRECON_DOCUMENT_FIELDS = [
  { key: "floor_plan_url", label: "Floor plans" },
  { key: "price_list_url", label: "Price list" },
  { key: "brochure_url", label: "Brochure" },
] as const;

/**
 * Fields of the client's form kept in meta: the upper end of the overview
 * ranges (the lower end is the project column), last updated, province,
 * postal code, the closing range and the SEO description.
 */
export const PRECON_FORM_META_KEYS = [
  "bedrooms_max",
  "bathrooms_max",
  "area_max",
  "garages_max",
  "last_updated",
  "province",
  "postal_code",
  "closing_min",
  "closing_max",
  "seo_description",
  // Project-wide lot size as typed ("40 x 110 ft"); the lot_size column only holds a number.
  "lot_size_text",
  // The overview boxes exactly as typed ("3-5", "2,060 - 2,689 sq ft"). The
  // detail page shows these verbatim; the backend reads the numbers from them.
  "bedrooms_text",
  "bathrooms_text",
  "area_text",
  "garages_text",
] as const;

/** Every meta key the editor shows as a named field (location sits in its own panel). */
export const PRECON_NAMED_META_KEYS: readonly string[] = [
  ...PRECON_LOCATION_META_FIELDS.map((f) => f.key),
  ...PRECON_META_FIELDS.map((f) => f.key),
  ...PRECON_DOCUMENT_FIELDS.map((f) => f.key),
  ...PRECON_FORM_META_KEYS,
];

const NAMED_META_KEYS = new Set<string>(PRECON_NAMED_META_KEYS);

export function isNamedMetaKey(key: string): boolean {
  return NAMED_META_KEYS.has(key);
}

export interface StudioPreconSummary {
  id: number;
  title: string;
  slug: string;
  status: string;
  publishedAt: string | null;
  address: string | null;
  price: number | null;
  developer: string | null;
  salesStage: PreconSalesStage | null;
  isFeatured: boolean;
  featuredOrder: number | null;
  image: string | null;
  assignmentCount: number;
}

export interface StudioPreconAttachment {
  url: string;
  title: string;
  mimeType: string;
}

export interface StudioPrecon extends StudioPreconSummary {
  wpId: number | null;
  body: string;
  excerpt: string;
  bedrooms: number | null;
  bathrooms: number | null;
  garages: number | null;
  area: number | null;
  lotSize: number | null;
  latitude: number | null;
  longitude: number | null;
  /** Last time the project row was saved (studio or admin). */
  updatedAt: string | null;
  attachments: StudioPreconAttachment[];
  meta: Record<string, string>;
}

interface RawStudioPrecon {
  id: number;
  wp_id?: number | null;
  title?: string | null;
  slug?: string | null;
  status?: string | null;
  published_at?: string | null;
  address?: string | null;
  price?: string | number | null;
  developer_name?: string | null;
  sales_stage?: string | null;
  is_featured?: boolean;
  featured_order?: number | null;
  featured_image_url?: string | null;
  assignment_count?: number;
  body?: string | null;
  excerpt?: string | null;
  bedrooms?: number | null;
  bathrooms?: string | number | null;
  garages?: number | null;
  area?: string | number | null;
  lot_size?: string | number | null;
  latitude?: string | number | null;
  longitude?: string | number | null;
  updated_at?: string | null;
  attachments?: Array<{ url?: string; title?: string; mime_type?: string }>;
  meta?: Record<string, unknown>;
}

const STAGES = new Set<string>(SALES_STAGES.map((s) => s.value));

export function mapStudioPreconSummary(raw: RawStudioPrecon): StudioPreconSummary {
  return {
    id: raw.id,
    title: raw.title?.trim() || `Project #${raw.id}`,
    slug: text(raw.slug),
    status: text(raw.status) || "draft",
    publishedAt: raw.published_at ?? null,
    address: orNull(raw.address),
    price: toNumber(raw.price),
    developer: orNull(raw.developer_name),
    salesStage: raw.sales_stage && STAGES.has(raw.sales_stage) ? (raw.sales_stage as PreconSalesStage) : null,
    isFeatured: Boolean(raw.is_featured),
    featuredOrder: raw.featured_order ?? null,
    image: orNull(raw.featured_image_url),
    assignmentCount: raw.assignment_count ?? 0,
  };
}

export function mapStudioPrecon(raw: RawStudioPrecon): StudioPrecon {
  const meta: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw.meta ?? {})) {
    if (value !== null && value !== undefined) meta[key] = String(value);
  }
  return {
    ...mapStudioPreconSummary(raw),
    wpId: raw.wp_id ?? null,
    body: text(raw.body),
    excerpt: text(raw.excerpt),
    bedrooms: raw.bedrooms ?? null,
    bathrooms: toNumber(raw.bathrooms),
    garages: raw.garages ?? null,
    area: toNumber(raw.area),
    lotSize: toNumber(raw.lot_size),
    latitude: toNumber(raw.latitude),
    longitude: toNumber(raw.longitude),
    updatedAt: raw.updated_at ?? null,
    attachments: (raw.attachments ?? [])
      .filter((a) => typeof a.url === "string" && a.url)
      .map((a) => ({ url: a.url as string, title: text(a.title), mimeType: text(a.mime_type) })),
    meta,
  };
}

/** Write payload, snake_case for the backend. All optional for PATCH. */
export interface StudioPreconInput {
  title?: string;
  slug?: string;
  status?: PreconStatus;
  body?: string;
  excerpt?: string;
  price?: number | null;
  bedrooms?: number | null;
  bathrooms?: number | null;
  garages?: number | null;
  area?: number | null;
  lot_size?: number | null;
  latitude?: number | null;
  longitude?: number | null;
  address?: string;
  developer_name?: string;
  sales_stage?: PreconSalesStage | "";
  is_featured?: boolean;
  featured_order?: number | null;
  attachments?: Array<{ url: string; title: string; mime_type: string }>;
  /** "" or null removes a key; keys not sent are kept. */
  meta?: Record<string, string | null>;
}

function mapPage<R, T>(data: RawPage<R>, map: (raw: R) => T): Page<T> {
  return { count: data.count ?? 0, next: Boolean(data.next), items: (data.results ?? []).map(map) };
}

export async function listStudioPrecon(
  token: string,
  params: { q?: string; status?: string; page?: number; pageSize?: number } = {},
  options: RequestOptions = {},
): Promise<Page<StudioPreconSummary>> {
  const data = await apiFetch<RawPage<RawStudioPrecon>>(`${STUDIO}/precon/`, {
    ...options,
    token,
    cache: "no-store",
    params: {
      q: params.q || undefined,
      status: params.status || undefined,
      page: params.page && params.page > 1 ? params.page : undefined,
      page_size: params.pageSize,
    },
  });
  return mapPage(data, mapStudioPreconSummary);
}

export async function getStudioPrecon(token: string, id: number, options: RequestOptions = {}): Promise<StudioPrecon> {
  return mapStudioPrecon(
    await apiFetch<RawStudioPrecon>(`${STUDIO}/precon/${id}/`, { ...options, token, cache: "no-store" }),
  );
}

export async function createStudioPrecon(token: string, input: StudioPreconInput): Promise<StudioPrecon> {
  return mapStudioPrecon(
    await apiFetch<RawStudioPrecon>(`${STUDIO}/precon/`, { method: "POST", token, body: input }),
  );
}

export async function updateStudioPrecon(token: string, id: number, input: StudioPreconInput): Promise<StudioPrecon> {
  return mapStudioPrecon(
    await apiFetch<RawStudioPrecon>(`${STUDIO}/precon/${id}/`, { method: "PATCH", token, body: input }),
  );
}

export async function deleteStudioPrecon(token: string, id: number): Promise<void> {
  await apiFetch<void>(`${STUDIO}/precon/${id}/`, { method: "DELETE", token });
}

export interface UploadedAsset {
  url: string;
  mimeType: string;
  title: string;
}

export async function uploadPreconAsset(token: string, form: FormData): Promise<UploadedAsset> {
  const raw = await apiFetch<{ url: string; mime_type?: string; title?: string }>(`${STUDIO}/precon/assets/`, {
    method: "POST",
    token,
    body: form,
    timeoutMs: 60_000,
  });
  return { url: raw.url, mimeType: text(raw.mime_type), title: text(raw.title) };
}

export interface BulkUploadResult {
  created: number;
  updated: number;
  skipped: number;
  errors: Array<{ row: number; wpId: string; error: string }>;
}

export async function bulkUploadPrecon(token: string, form: FormData): Promise<BulkUploadResult> {
  const raw = await apiFetch<{
    created?: number;
    updated?: number;
    skipped?: number;
    errors?: Array<{ row: number; wp_id?: string; error: string }>;
  }>("/api/mls/precon-properties/bulk-upload/", { method: "POST", token, body: form, timeoutMs: 120_000 });
  return {
    created: raw.created ?? 0,
    updated: raw.updated ?? 0,
    skipped: raw.skipped ?? 0,
    errors: (raw.errors ?? []).map((e) => ({ row: e.row, wpId: e.wp_id ?? "", error: e.error })),
  };
}

/* -------------------------------------------------------------------------- */
/* Submission review                                                           */
/* -------------------------------------------------------------------------- */

export const REVIEW_QUEUES = [
  { key: "open", label: "To review" },
  { key: "withdrawals", label: "Withdrawals" },
  { key: "needs_changes", label: "Needs changes" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
  { key: "archived", label: "Archived" },
  { key: "all", label: "All" },
] as const;
export type ReviewQueue = (typeof REVIEW_QUEUES)[number]["key"];

/**
 * `withdrawn` is only offered while the owner has asked to take the listing down.
 * `archived` takes any listing off the site but keeps the record (restorable).
 * `submitted` is only a restore: a listing archived for a withdrawal request
 * goes back to the status it had.
 */
export type ReviewDecision =
  | "submitted"
  | "under_review"
  | "needs_changes"
  | "approved"
  | "rejected"
  | "withdrawn"
  | "archived";

export const DECISION_LABELS: Record<ReviewDecision, string> = {
  submitted: "Restore to submitted",
  under_review: "Start review",
  needs_changes: "Request changes",
  approved: "Approve and publish",
  rejected: "Reject",
  withdrawn: "Confirm withdrawal",
  archived: "Archive listing",
};

/** Decisions that must explain themselves to the submitter (backend enforces). */
export const NOTE_REQUIRED: ReadonlySet<ReviewDecision> = new Set(["needs_changes", "rejected"]);

export interface ReviewSubmissionSummary {
  id: number;
  purpose: string;
  purposeLabel: string;
  status: string;
  statusLabel: string;
  submitterTypeLabel: string;
  title: string;
  address: string;
  city: string;
  askingPrice: number | null;
  assignmentFee: number | null;
  contactName: string;
  contactEmail: string;
  submittedAt: string | null;
  reviewedAt: string | null;
  preconId: number | null;
  preconTitle: string | null;
  coverUrl: string | null;
  photoCount: number;
  /** Pinned to the homepage "New assignments" rail. */
  isFeatured: boolean;
  /** 1 shows first; null sorts pinned rows by newest. */
  featuredOrder: number | null;
  /** When the owner asked us to take the listing down; null when no request is open. */
  withdrawalRequestedAt: string | null;
  withdrawalReason: string;
  /** Archived at once because of the owner's withdrawal request (not by staff). */
  archivedForWithdrawal: boolean;
  /** The status before it was archived: where a restore puts it back. Empty when not archived. */
  statusBeforeArchive: string;
  /** The latest status change by anyone. `reviewedAt` stays the first publish date. */
  statusChangedAt: string | null;
}

/**
 * The owner asked to withdraw and staff haven't confirmed, restored or dismissed it.
 * New requests archive the listing at once; older ones left it up until staff acted.
 */
export function hasPendingWithdrawal(
  item: Pick<ReviewSubmissionSummary, "withdrawalRequestedAt" | "status" | "archivedForWithdrawal">,
) {
  if (!item.withdrawalRequestedAt) return false;
  if (item.status === "archived") return item.archivedForWithdrawal;
  return item.status !== "withdrawn";
}

const STATUS_WORDS: Record<string, string> = {
  submitted: "submitted",
  under_review: "under review",
  needs_changes: "needs changes",
  approved: "approved (live)",
};

/** "approved (live)", "under review"…: where a withdrawal restore puts the listing back. */
export function restoreStatusLabel(item: Pick<ReviewSubmissionSummary, "statusBeforeArchive">): string {
  return STATUS_WORDS[item.statusBeforeArchive] ?? "under review";
}

export interface ReviewMedia {
  id: number;
  type: string;
  typeLabel: string;
  url: string;
  name: string;
}

export interface ReviewSubmission extends ReviewSubmissionSummary {
  projectName: string;
  builderName: string;
  addressLine2: string;
  province: string;
  postalCode: string;
  propertyType: string;
  ownershipTitle: string;
  bedrooms: number | null;
  bathrooms: number | null;
  storeys: number | null;
  floors: string;
  parking: string;
  locker: string;
  garage: string;
  lotSize: string;
  maintenanceFees: number | null;
  interiorAreaSqft: number | null;
  availableFrom: string | null;
  description: string;
  incentives: string[];
  amenities: string[];
  keyFeatures: string[];
  agreementDate: string | null;
  occupancyDate: string | null;
  originalPurchasePrice: number | null;
  depositPaid: number | null;
  signingAmount: number | null;
  contactPhone: string;
  consentToAdvertise: boolean;
  ownershipConfirmed: boolean;
  publicationConsent: boolean;
  reviewNote: string;
  submittedIp: string | null;
  submittedUserAgent: string;
  submittedByEmail: string | null;
  reviewedByEmail: string | null;
  media: ReviewMedia[];
  allowedDecisions: ReviewDecision[];
  /** Map pin. Geocoded from the address unless staff typed it (coordinatesManual). */
  latitude: number | null;
  longitude: number | null;
  coordinatesManual: boolean;
}

type RawSubmission = Record<string, unknown> & { id: number };

const DECISIONS = new Set<string>(Object.keys(DECISION_LABELS));

export function mapReviewSummary(raw: RawSubmission): ReviewSubmissionSummary {
  const address = text(raw.address_line_1);
  return {
    id: raw.id,
    purpose: text(raw.purpose),
    purposeLabel: text(raw.purpose_label) || text(raw.purpose),
    status: text(raw.status),
    statusLabel: text(raw.status_label) || text(raw.status),
    submitterTypeLabel: text(raw.submitter_type_label),
    title: text(raw.project_name).trim() || address || `Submission #${raw.id}`,
    address,
    city: text(raw.city),
    askingPrice: toNumber(raw.asking_price as string | number | null),
    assignmentFee: toNumber(raw.assignment_fee as string | number | null),
    contactName: text(raw.contact_name),
    contactEmail: text(raw.contact_email),
    submittedAt: orNull(raw.submitted_at),
    reviewedAt: orNull(raw.reviewed_at),
    preconId: typeof raw.precon_property === "number" ? raw.precon_property : null,
    preconTitle: orNull(raw.precon_title),
    coverUrl: orNull(raw.cover_url),
    photoCount: typeof raw.photo_count === "number" ? raw.photo_count : 0,
    isFeatured: raw.is_featured === true,
    featuredOrder: typeof raw.featured_order === "number" ? raw.featured_order : null,
    withdrawalRequestedAt: orNull(raw.withdrawal_requested_at),
    withdrawalReason: text(raw.withdrawal_reason),
    archivedForWithdrawal: raw.archived_for_withdrawal === true,
    statusBeforeArchive: text(raw.status_before_archive),
    statusChangedAt: orNull(raw.status_changed_at),
  };
}

/** A JSON list of strings; anything else reads as empty. */
function textList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.trim() !== "") : [];
}

export function mapReviewSubmission(raw: RawSubmission): ReviewSubmission {
  const media = Array.isArray(raw.media) ? (raw.media as Array<Record<string, unknown>>) : [];
  const allowed = Array.isArray(raw.allowed_decisions) ? (raw.allowed_decisions as unknown[]) : [];
  return {
    ...mapReviewSummary(raw),
    projectName: text(raw.project_name),
    builderName: text(raw.builder_name),
    addressLine2: text(raw.address_line_2),
    province: text(raw.province),
    postalCode: text(raw.postal_code),
    propertyType: text(raw.property_type),
    ownershipTitle: text(raw.ownership_title),
    bedrooms: toNumber(raw.bedrooms as string | number | null),
    bathrooms: toNumber(raw.bathrooms as string | number | null),
    storeys: toNumber(raw.storeys as string | number | null),
    floors: text(raw.floors),
    parking: text(raw.parking),
    locker: text(raw.locker),
    garage: text(raw.garage),
    lotSize: text(raw.lot_size),
    maintenanceFees: toNumber(raw.maintenance_fees as string | number | null),
    interiorAreaSqft: toNumber(raw.interior_area_sqft as string | number | null),
    availableFrom: orNull(raw.available_from),
    description: text(raw.description),
    incentives: textList(raw.incentives),
    amenities: textList(raw.amenities),
    keyFeatures: textList(raw.key_features),
    agreementDate: orNull(raw.agreement_date),
    occupancyDate: orNull(raw.occupancy_date),
    originalPurchasePrice: toNumber(raw.original_purchase_price as string | number | null),
    depositPaid: toNumber(raw.deposit_paid as string | number | null),
    signingAmount: toNumber(raw.signing_amount as string | number | null),
    contactPhone: text(raw.contact_phone),
    consentToAdvertise: Boolean(raw.consent_to_advertise),
    ownershipConfirmed: Boolean(raw.ownership_confirmed),
    publicationConsent: Boolean(raw.publication_consent),
    reviewNote: text(raw.review_note),
    submittedIp: orNull(raw.submitted_ip),
    submittedUserAgent: text(raw.submitted_user_agent),
    submittedByEmail: orNull(raw.submitted_by_email),
    reviewedByEmail: orNull(raw.reviewed_by_email),
    media: media
      .filter((m) => typeof m.url === "string" && m.url)
      .map((m) => ({
        id: Number(m.id),
        type: text(m.media_type),
        typeLabel: text(m.media_type_label) || text(m.media_type),
        url: m.url as string,
        name: text(m.name),
      })),
    allowedDecisions: allowed.filter((d): d is ReviewDecision => typeof d === "string" && DECISIONS.has(d)),
    latitude: toNumber(raw.latitude as string | number | null),
    longitude: toNumber(raw.longitude as string | number | null),
    coordinatesManual: raw.coordinates_manual === true,
  };
}

export type QueueCounts = Record<ReviewQueue, number>;

export async function listReviewQueue(
  token: string,
  params: { queue?: ReviewQueue; purpose?: string; q?: string; page?: number } = {},
  options: RequestOptions = {},
): Promise<Page<ReviewSubmissionSummary> & { counts: QueueCounts }> {
  const data = await apiFetch<RawPage<RawSubmission> & { counts?: Partial<QueueCounts> }>(`${STUDIO}/submissions/`, {
    ...options,
    token,
    cache: "no-store",
    params: {
      queue: params.queue,
      purpose: params.purpose || undefined,
      q: params.q || undefined,
      page: params.page && params.page > 1 ? params.page : undefined,
    },
  });
  const counts = Object.fromEntries(
    REVIEW_QUEUES.map(({ key }) => [key, data.counts?.[key] ?? 0]),
  ) as QueueCounts;
  return { ...mapPage(data, mapReviewSummary), counts };
}

export async function getReviewSubmission(token: string, id: number, options: RequestOptions = {}): Promise<ReviewSubmission> {
  return mapReviewSubmission(
    await apiFetch<RawSubmission>(`${STUDIO}/submissions/${id}/`, { ...options, token, cache: "no-store" }),
  );
}

export interface DecisionInput {
  status: ReviewDecision;
  review_note: string;
  precon_property?: number | null;
  notify?: boolean;
}

export async function decideSubmission(
  token: string,
  id: number,
  input: DecisionInput,
): Promise<ReviewSubmission & { emailed: boolean }> {
  const raw = await apiFetch<RawSubmission & { emailed?: boolean }>(`${STUDIO}/submissions/${id}/decision/`, {
    method: "POST",
    token,
    body: input,
  });
  return { ...mapReviewSubmission(raw), emailed: Boolean(raw.emailed) };
}

/**
 * Keep the listing and close the owner's withdrawal request. A listing archived
 * for the request goes back to the status it had (statusBeforeArchive).
 */
export async function dismissWithdrawal(token: string, id: number): Promise<ReviewSubmission> {
  return mapReviewSubmission(
    await apiFetch<RawSubmission>(`${STUDIO}/submissions/${id}/withdrawal/dismiss/`, { method: "POST", token }),
  );
}

export async function featureSubmission(
  token: string,
  id: number,
  input: { isFeatured: boolean; featuredOrder: number | null },
): Promise<ReviewSubmission> {
  return mapReviewSubmission(
    await apiFetch<RawSubmission>(`${STUDIO}/submissions/${id}/feature/`, {
      method: "PATCH",
      token,
      body: {
        is_featured: input.isFeatured,
        featured_order: input.isFeatured ? input.featuredOrder : null,
      },
    }),
  );
}

export async function linkSubmissionPrecon(token: string, id: number, preconId: number | null): Promise<ReviewSubmission> {
  return mapReviewSubmission(
    await apiFetch<RawSubmission>(`${STUDIO}/submissions/${id}/precon/`, {
      method: "PATCH",
      token,
      body: { precon_property: preconId },
    }),
  );
}

/**
 * Staff-editable submission fields (snake_case, as the backend takes them).
 * Status, consents and submitter identity are deliberately absent.
 */
export type SubmissionEditInput = Partial<{
  address_line_1: string;
  address_line_2: string;
  city: string;
  province: string;
  postal_code: string;
  property_type: string;
  ownership_title: string;
  bedrooms: number | null;
  bathrooms: number | null;
  storeys: number | null;
  floors: string;
  parking: string;
  locker: string;
  garage: string;
  lot_size: string;
  maintenance_fees: number | null;
  interior_area_sqft: number | null;
  asking_price: number | null;
  available_from: string | null;
  description: string;
  incentives: string[];
  amenities: string[];
  key_features: string[];
  project_name: string;
  builder_name: string;
  agreement_date: string | null;
  occupancy_date: string | null;
  original_purchase_price: number | null;
  deposit_paid: number | null;
  assignment_fee: number | null;
  signing_amount: number | null;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  /** Send both or neither: a pair sets a manual map pin, two nulls hand it back to the geocoder. */
  latitude: number | null;
  longitude: number | null;
}>;

export async function updateSubmission(token: string, id: number, input: SubmissionEditInput): Promise<ReviewSubmission> {
  return mapReviewSubmission(
    await apiFetch<RawSubmission>(`${STUDIO}/submissions/${id}/`, { method: "PATCH", token, body: input }),
  );
}

/** Permanently remove a submission and its uploaded media. */
export async function deleteSubmission(token: string, id: number): Promise<void> {
  await apiFetch<void>(`${STUDIO}/submissions/${id}/`, { method: "DELETE", token });
}
