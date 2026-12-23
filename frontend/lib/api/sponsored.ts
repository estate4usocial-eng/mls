import { apiFetch, type RequestOptions } from "@/lib/api/client";
import { mapPropertySummary } from "@/lib/api/mappers";
import type { BackendPropertySummary } from "@/lib/types/backend";
import type { PropertySummary } from "@/lib/types/domain";

/**
 * Sponsored listings: MLS® listings chosen in Studio → Sponsored listings by
 * brokerage, agent or MLS® number, with pinned listings first.
 */
export interface SponsoredPage {
  count: number;
  page: number;
  pageSize: number;
  pinnedCount: number;
  listings: Array<PropertySummary & { isPinned: boolean }>;
}

type RawSponsored = BackendPropertySummary & { is_pinned?: boolean };

interface RawSponsoredPage {
  count?: number;
  page?: number;
  page_size?: number;
  pinned_count?: number;
  results?: RawSponsored[];
}

/** Sponsored cards look exactly like every other listing card (same badges). */
export function mapSponsoredRows(rows: RawSponsored[] | undefined) {
  return (rows ?? []).map((row) => ({
    ...mapPropertySummary(row),
    isPinned: Boolean(row.is_pinned),
  }));
}

export async function getSponsoredListings(
  { page = 1, pageSize = 24 }: { page?: number; pageSize?: number } = {},
  options: RequestOptions = {},
): Promise<SponsoredPage> {
  const data = await apiFetch<RawSponsoredPage>("/api/home/sponsored-listings/", {
    revalidate: 60,
    ...options,
    params: { page, page_size: pageSize, ...options.params },
  });
  return {
    count: data.count ?? 0,
    page: data.page ?? page,
    pageSize: data.page_size ?? pageSize,
    pinnedCount: data.pinned_count ?? 0,
    listings: mapSponsoredRows(data.results),
  };
}

/* ---------------------------------------------------------------- Studio */

export type SponsoredTransaction = "sale" | "rent" | "any";
export type SponsoredPropertyClass = "any" | "residential" | "commercial";
export type SponsoredSort = "newest" | "price_desc" | "price_asc";

export interface SponsoredAgent {
  key: string;
  name: string;
}

export interface SponsoredSettings {
  brokerages: string[];
  agents: SponsoredAgent[];
  mls_numbers: string[];
  excluded_mls_numbers: string[];
  cities: string[];
  transaction: SponsoredTransaction;
  /** Narrow to homes only, commercial only, or both. */
  property_class: SponsoredPropertyClass;
  sort: SponsoredSort;
  updated_at?: string | null;
}

export interface SponsoredStudioBody {
  settings: SponsoredSettings;
  preview: { count: number; pinned_count: number; matching_count: number; results: RawSponsored[] };
}

export interface BrokerageSuggestion {
  name: string;
  count: number;
}

export interface AgentSuggestion {
  key: string;
  name: string;
  brokerage: string;
  count: number;
}
