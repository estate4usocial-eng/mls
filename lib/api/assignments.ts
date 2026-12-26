/**
 * Exclusive Assignments (scope #13, #2e): approved user-submitted listings from
 * mls-v2 `listing-submissions/public/`. These are not MLS® listings — owners,
 * agents and builders submit them through /sell/list and staff approve them —
 * so they get their own pages rather than /property/<key>.
 *
 * The public serializer never includes the seller's contact details or their
 * original purchase price. The deposit paid, assignment fee and signing amount
 * are public (buyers compare them). Floor plans, features & finishes and the
 * site plan are listed here only as counts; the files are released behind the
 * phone check (requestAssignmentDocuments). "Other (private)" documents are
 * never public.
 */

import { assignmentKeyPath } from "@/lib/seo/urls";
import { API_BASE_URL, apiFetch, type RequestOptions } from "@/lib/api/client";
import { toNumber } from "@/lib/utils/format";

const BASE = "/api/mls/listing-submissions/public";

export type SubmissionPurpose = "sale" | "rent" | "assignment";

export interface PublicListing {
  id: number;
  purpose: SubmissionPurpose;
  /** "Owner", "Agent" or "Builder". */
  sourceLabel: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  province: string;
  postalCode: string;
  propertyType: string;
  /** Freehold, Condominium, Leasehold or POTL; empty when the seller skipped it. */
  ownership: string;
  beds: number | null;
  baths: number | null;
  sqft: number | null;
  askingPrice: number | null;
  availableFrom: string | null;
  description: string;
  projectName: string;
  builderName: string;
  occupancyDate: string | null;
  storeys: number | null;
  floors: string;
  parking: string;
  locker: string;
  garage: string;
  lotSize: string;
  maintenanceFees: number | null;
  /** Public since the assignment page redesign; the original price stays private. */
  depositPaid: number | null;
  assignmentFee: number | null;
  /** Due from the buyer at signing; public like the deposit and fee. */
  signingAmount: number | null;
  preconProjectId: number | null;
  publishedAt: string | null;
  photos: string[];
  incentives: string[];
  amenities: string[];
  keyFeatures: string[];
  latitude: number | null;
  longitude: number | null;
  /** How many of each buyer document there are; the files sit behind the phone gate. */
  documents: Record<AssignmentDocumentType, number>;
}

export type AssignmentDocumentType = "floor_plan" | "features_finishes" | "site_plan";

export const ASSIGNMENT_DOCUMENT_LABELS: Record<AssignmentDocumentType, string> = {
  floor_plan: "Floor plans",
  features_finishes: "Features & finishes",
  site_plan: "Site plan",
};

export interface PublicListingPage {
  count: number;
  page: number;
  pageSize: number;
  results: PublicListing[];
  /** Cities that currently have at least one approved assignment (from the API). */
  availableCities: string[];
}

export interface AssignmentQuery {
  city?: string;
  priceMin?: number;
  priceMax?: number;
  bedsMin?: number;
  preconProjectId?: number;
  page?: number;
  pageSize?: number;
  /** "featured": Studio pins first (by position), then newest approved. */
  ordering?: "featured";
}

/** Local-storage media comes back as a path; Cloudinary as an absolute URL. */
export function absoluteMediaUrl(url: string): string {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  return `${API_BASE_URL.replace(/\/$/, "")}/${url.replace(/^\//, "")}`;
}

/** next/image only optimises hosts in next.config; anything else renders as-is. */
export function isOptimizableImage(url: string): boolean {
  return /^https:\/\/res\.cloudinary\.com\//i.test(url);
}

export function mapPublicListing(row: Record<string, unknown>): PublicListing {
  const media = Array.isArray(row.media) ? (row.media as Array<Record<string, unknown>>) : [];
  const str = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  return {
    id: Number(row.id),
    purpose: (str(row.purpose) || "sale") as SubmissionPurpose,
    sourceLabel: str(row.source_label),
    addressLine1: str(row.address_line_1),
    addressLine2: str(row.address_line_2),
    city: str(row.city),
    province: str(row.province),
    postalCode: str(row.postal_code),
    propertyType: str(row.property_type),
    ownership: str(row.ownership_title),
    beds: toNumber(row.bedrooms),
    baths: toNumber(row.bathrooms),
    sqft: toNumber(row.interior_area_sqft),
    askingPrice: toNumber(row.asking_price),
    availableFrom: str(row.available_from) || null,
    description: str(row.description),
    projectName: str(row.project_name),
    builderName: str(row.builder_name),
    occupancyDate: str(row.occupancy_date) || null,
    storeys: toNumber(row.storeys),
    floors: str(row.floors),
    parking: str(row.parking),
    locker: str(row.locker),
    garage: str(row.garage),
    lotSize: str(row.lot_size),
    maintenanceFees: toNumber(row.maintenance_fees),
    depositPaid: toNumber(row.deposit_paid),
    assignmentFee: toNumber(row.assignment_fee),
    signingAmount: toNumber(row.signing_amount),
    preconProjectId: toNumber(row.precon_property),
    publishedAt: str(row.published_at) || null,
    photos: media.map((item) => absoluteMediaUrl(str(item.file_url))).filter(Boolean),
    incentives: strList(row.incentives),
    amenities: strList(row.amenities),
    keyFeatures: strList(row.key_features),
    latitude: toNumber(row.latitude),
    longitude: toNumber(row.longitude),
    documents: {
      floor_plan: docCount(row.documents, "floor_plan"),
      features_finishes: docCount(row.documents, "features_finishes"),
      site_plan: docCount(row.documents, "site_plan"),
    },
  };
}

function strList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string").map((item) => item.trim()).filter(Boolean)
    : [];
}

function docCount(documents: unknown, key: AssignmentDocumentType): number {
  if (!documents || typeof documents !== "object") return 0;
  const value = Number((documents as Record<string, unknown>)[key]);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/** Project name first (buyers search assignments by project), else the address. */
export function assignmentTitle(listing: PublicListing): string {
  if (listing.projectName) return listing.projectName;
  return listing.addressLine1 || `${listing.propertyType} in ${listing.city}`;
}

/** `/property/assignment-{id}-{slug}`, like every other listing. */
export function assignmentPath(listing: PublicListing): string {
  return assignmentKeyPath(listing.id, `${assignmentTitle(listing)} ${listing.city}`);
}

/** Inquiry key for an assignment. Server-safe (the detail page renders it). */
export function assignmentLeadKey(id: number): string {
  return `ASSIGNMENT-${id}`;
}

function parseAvailableCities(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const cities: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const city = item.trim();
    if (!city) continue;
    const key = city.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cities.push(city);
  }
  return cities;
}

/** True when the listing has at least one usable photo URL for cards/gallery. */
export function listingHasPhoto(listing: PublicListing): boolean {
  return Boolean(listing.photos[0]);
}

export async function getPublicAssignments(
  query: AssignmentQuery = {},
  options: RequestOptions = {},
): Promise<PublicListingPage> {
  const data = await apiFetch<{
    count?: number;
    page?: number;
    page_size?: number;
    results?: Array<Record<string, unknown>>;
    available_cities?: unknown;
  }>(`${BASE}/`, {
    revalidate: 300,
    ...options,
    params: {
      purpose: "assignment",
      city: query.city,
      price_min: query.priceMin,
      price_max: query.priceMax,
      beds_min: query.bedsMin,
      precon_property: query.preconProjectId,
      page: query.page,
      page_size: query.pageSize,
      ordering: query.ordering,
    },
  });
  return {
    count: data.count ?? 0,
    page: data.page ?? 1,
    pageSize: data.page_size ?? 12,
    results: (data.results ?? []).map(mapPublicListing),
    availableCities: parseAvailableCities(data.available_cities),
  };
}

export async function getPublicAssignment(id: number, options: RequestOptions = {}): Promise<PublicListing> {
  const row = await apiFetch<Record<string, unknown>>(`${BASE}/${id}/`, { revalidate: 300, ...options });
  return mapPublicListing(row);
}

export async function getSimilarAssignments(id: number, options: RequestOptions = {}): Promise<PublicListing[]> {
  const rows = await apiFetch<Array<Record<string, unknown>>>(`${BASE}/${id}/similar/`, {
    revalidate: 600,
    ...options,
    params: { limit: 4 },
  });
  return (rows ?? []).map(mapPublicListing);
}

/**
 * Releases an assignment's floor plans or other buyer documents. The backend
 * requires a verified phone (403) and an approved assignment with that
 * document (404).
 */
export async function requestAssignmentDocuments(
  token: string,
  id: number,
  type: AssignmentDocumentType,
): Promise<Array<{ name: string; url: string }>> {
  const data = await apiFetch<{ files?: Array<{ name?: string; url?: string }> }>(
    `/api/mls/listing-submissions/public/${id}/document/`,
    { method: "POST", token, body: { type } },
  );
  return (data.files ?? [])
    .map((file) => ({ name: (file.name ?? "").trim(), url: absoluteMediaUrl((file.url ?? "").trim()) }))
    .filter((file) => file.url);
}
