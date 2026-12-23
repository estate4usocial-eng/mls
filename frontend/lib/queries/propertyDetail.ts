import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { EMPTY_LISTINGS, peerQuery } from "@/components/property/listingPeers";
import { getClimateRisk } from "@/lib/api/climate";
import {
  getListingEngagement,
  getPropertySnapshots,
  type ListingEngagement,
} from "@/lib/api/neighbourhood";
import {
  getPropertyComparables,
  getSimilarProperties,
  searchProperties,
} from "@/lib/api/properties";
import { getZonedSchools } from "@/lib/api/schoolBoundaries";
import { getSchoolsNear } from "@/lib/api/schools";
import type { PropertyDetail, PropertySummary } from "@/lib/types/domain";

/**
 * Every client-fetched section of the MLS property page, defined once.
 *
 * The page prefetches all of them as soon as it mounts (PrefetchPropertyTabs),
 * so a tab opened later already has its data. The panels read the same keys,
 * show a skeleton while a request is in flight and a retry note when it
 * failed — never an empty "no data" message that is really "not loaded yet".
 */

const DETAIL_STALE = 5 * 60_000;

export const engagementQuery = (listingKey: string) =>
  queryOptions({
    queryKey: ["property", "engagement", listingKey],
    queryFn: () => getListingEngagement(listingKey),
    staleTime: DETAIL_STALE,
  });

export const climateQuery = (latitude: number, longitude: number) =>
  queryOptions({
    queryKey: ["property", "climate-risk", latitude, longitude],
    queryFn: () => getClimateRisk(latitude, longitude),
    staleTime: 60 * 60_000,
  });

export const snapshotsQuery = (listingKey: string) =>
  queryOptions({
    queryKey: ["property", "snapshots", listingKey],
    queryFn: () => getPropertySnapshots(listingKey),
    staleTime: DETAIL_STALE,
  });

export const schoolsQuery = (latitude: number, longitude: number) =>
  queryOptions({
    queryKey: ["property", "schools", latitude, longitude],
    queryFn: () => getSchoolsNear(latitude, longitude, { radiusKm: 8 }),
    staleTime: 60 * 60_000,
  });

/** Schools whose board-published catchment contains this home. */
export const zonedSchoolsQuery = (latitude: number, longitude: number) =>
  queryOptions({
    queryKey: ["property", "zoned-schools", latitude, longitude],
    queryFn: () => getZonedSchools(latitude, longitude),
    staleTime: 60 * 60_000,
  });

/** "Similar" recommendations for a listing, shared by the side rail and Comparables. */
export const recommendedQuery = (listingKey: string) =>
  queryOptions({
    queryKey: ["property", "recommended", listingKey],
    queryFn: () => getSimilarProperties(listingKey),
    staleTime: DETAIL_STALE,
  });

export const similarQuery = (property: PropertyDetail, client: QueryClient) =>
  // Keyed by listing id: one id is one property payload, not the object itself.
  // eslint-disable-next-line @tanstack/query/exhaustive-deps
  queryOptions({
    queryKey: ["property", "similar", property.id],
    staleTime: DETAIL_STALE,
    queryFn: async (): Promise<PropertySummary[]> => {
      const [recommended, peers] = await Promise.all([
        client.fetchQuery(recommendedQuery(property.id)).catch(() => [] as PropertySummary[]),
        searchProperties(
          peerQuery(property, {
            status: "Active",
            transaction: property.isLease ? "rent" : "sale",
            limit: 6,
          }),
        ).catch(() => EMPTY_LISTINGS),
      ]);
      let items = recommended.filter((item) => item.id !== property.id);
      if (items.length < 3) {
        const extra = peers.items.filter(
          (item) =>
            item.id !== property.id &&
            !items.some((row) => row.id === item.id) &&
            (property.uiType == null || item.uiType == null || item.uiType === property.uiType),
        );
        items = [...items, ...extra];
      }
      return items;
    },
  });

export type ComparablesPayload = {
  sale: PropertySummary[];
  sold: PropertySummary[];
  rent: PropertySummary[];
  engagement: ListingEngagement | null;
};

/**
 * Comparables for a listing. Keyed by viewer because sold comps unlock on
 * sign-in. Fallback searches run only for a group the comps call left thin,
 * so a well-covered listing costs two requests, not six.
 */
export const comparablesQuery = (
  property: PropertyDetail,
  viewer: number | "anon",
  client: QueryClient,
) =>
  // Keyed by listing id: one id is one property payload, not the object itself.
  // eslint-disable-next-line @tanstack/query/exhaustive-deps
  queryOptions({
    queryKey: ["property", "comparables", property.id, viewer],
    staleTime: DETAIL_STALE,
    queryFn: async (): Promise<ComparablesPayload> => {
      const dropSelf = (items: PropertySummary[]) =>
        items.filter((item) => item.id !== property.id);
      const sameType = (items: PropertySummary[]) =>
        property.uiType
          ? items.filter((item) => !item.uiType || item.uiType === property.uiType)
          : items;
      const none = Promise.resolve(EMPTY_LISTINGS);

      const [comps, engagement] = await Promise.all([
        getPropertyComparables(property.id, 4).catch(() => ({
          sale: [] as PropertySummary[],
          sold: [] as PropertySummary[],
          rent: [] as PropertySummary[],
        })),
        client.fetchQuery(engagementQuery(property.id)).catch(() => null),
      ]);

      let sale = sameType(dropSelf(comps.sale));
      let sold = sameType(dropSelf(comps.sold));
      let rent = dropSelf(comps.rent);

      if (sale.length < 2 || sold.length < 2 || rent.length < 2) {
        const [recommended, soldFallback, rentFallback, saleFallback] = await Promise.all([
          sale.length < 2
            ? client.fetchQuery(recommendedQuery(property.id)).catch(() => [] as PropertySummary[])
            : Promise.resolve([] as PropertySummary[]),
          sold.length < 2
            ? searchProperties(peerQuery(property, { status: "Sold", limit: 6 })).catch(
                () => EMPTY_LISTINGS,
              )
            : none,
          rent.length < 2
            ? searchProperties(
                peerQuery(property, { transaction: "rent", status: "Active", limit: 6 }),
              ).catch(() => EMPTY_LISTINGS)
            : none,
          sale.length < 2
            ? searchProperties(
                peerQuery(property, { status: "Active", transaction: "sale", limit: 8 }),
              ).catch(() => EMPTY_LISTINGS)
            : none,
        ]);
        if (sale.length < 2) {
          const fromRec = sameType(dropSelf(recommended));
          const fromSearch = sameType(dropSelf(saleFallback.items)).filter(
            (item) => !fromRec.some((row) => row.id === item.id),
          );
          sale = [...fromRec, ...fromSearch];
        }
        if (sold.length < 2) sold = sameType(dropSelf(soldFallback.items));
        if (rent.length < 2) rent = dropSelf(rentFallback.items);
      }
      return { sale, sold, rent, engagement };
    },
  });
