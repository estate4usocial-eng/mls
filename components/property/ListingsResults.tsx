"use client";

import { SoldDataNotice } from "@/components/legal/ListingNotice";
import { SoldUnlockButtons } from "@/components/sold/SoldUnlockButtons";
import { canViewSold } from "@/lib/sold/gate";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/providers/AuthProvider";
import { PropertyCard } from "@/components/property/PropertyCard";
import { PropertyRow } from "@/components/property/PropertyRow";
import { ViewToggle } from "@/components/property/ViewToggle";
import { Pagination } from "@/components/ui/Pagination";
import { EmptyState, ErrorState, PropertyGridSkeleton } from "@/components/ui/States";
import { useListingView } from "@/lib/hooks/useListingView";
import { useMediaQuery } from "@/lib/hooks/useMediaQuery";
import {
  listingQueryFromSearch,
  listingsSearchQuery,
  useListingFacets,
  useListingsSearch,
  useOtherTypes,
} from "@/lib/queries/properties";
import { isMlsTransaction } from "@/lib/search/filterSchema";
import { FILTER_GROUP_REMOVAL, queryWithoutGroup } from "@/lib/search/mlsFilters";
import {
  PAGE_SIZE,
  buildListingHref,
  buildListingQueryString,
  currentPage,
  hasActiveFilters,
} from "@/lib/utils/searchParams";
import { backendStatusGroup, statusGroup } from "@/lib/utils/status";
import { citiesLabel, splitCities } from "@/lib/constants/areas";

/**
 * Client listings grid. Fetches mls-backend `GET /api/mls/properties/filter/`
 * (via same-origin proxy) so DevTools Network shows the real backend JSON.
 *
 * Grid / list is client state — same URL, no refetch, layoutId morph between.
 */
export function ListingsResults({ isStaff = false }: { isStaff?: boolean }) {
  const params = useSearchParams();
  const search = params.toString();
  const query = listingQueryFromSearch(params);
  const page = currentPage(query);
  const [view, setView] = useListingView();
  /*
   * The grid <-> list layoutId morph measures ~70 elements on every render
   * while enabled, so it is switched on only around a view change (the old
   * view must render once with layoutIds before the swap) and off after.
   */
  const [morphing, setMorphing] = useState(false);
  const changeView = useCallback(
    (next: typeof view) => {
      if (next === view) return;
      setMorphing(true);
      requestAnimationFrame(() => setView(next));
    },
    [view, setView],
  );
  useEffect(() => {
    if (!morphing) return;
    const timer = setTimeout(() => setMorphing(false), 700);
    return () => clearTimeout(timer);
  }, [morphing, view]);
  const listAllowed = useMediaQuery("(min-width: 768px)");
  const effectiveView = listAllowed ? view : "grid";
  const group = backendStatusGroup(query.status);
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [dismissTruncation, setDismissTruncation] = useState(false);
  const [dismissSoldNote, setDismissSoldNote] = useState(false);

  // Sold listings always load. Signed out, they come back as locked cards
  // (no prices, dates or details) and a note below explains how to unlock them.
  const { data: result, isPending, isError, error, isFetching, refetch } = useListingsSearch(search);

  // On an empty MLS result, facets name the filter whose removal helps most.
  const emptyMls =
    Boolean(result && result.items.length === 0) && isMlsTransaction(query.transaction ?? "sale");
  const { data: emptyFacets } = useListingFacets(search, emptyMls && hasActiveFilters(query));
  const hint = emptyMls ? emptyFacets?.emptyHint : null;
  const hintQuery = hint ? queryWithoutGroup(query, hint.group) : null;
  // The typed home may be listed under another tab (sold, for rent, for sale).
  const otherTypes = useOtherTypes(query, emptyMls);

  // Prefetch the next page while the user scans this one.
  useEffect(() => {
    if (!result || result.total <= page * PAGE_SIZE) return;
    const nextSearch = buildListingQueryString({ ...query, page: page + 1, view: undefined });
    void queryClient.prefetchQuery(listingsSearchQuery(nextSearch));
    // Depend on serialized search + page, not the query object identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result?.total, page, search, queryClient]);

  useEffect(() => {
    setDismissTruncation(false);
    setDismissSoldNote(false);
  }, [search]);

  if (isPending && !result) {
    return <PropertyGridSkeleton />;
  }

  if (isError || !result) {
    return (
      <ErrorState
        title="Listings unavailable"
        description={`${error?.message ?? "We couldn't load listings right now."} Please try again in a moment.`}
      />
    );
  }

  if (result.items.length === 0 && otherTypes.message) {
    const { title, description, links } = otherTypes.message;
    return (
      <div role="status">
        <EmptyState
          title={title}
          description={description}
          action={links[0]}
          secondaryAction={links[1]}
        />
      </div>
    );
  }

  if (result.items.length === 0 && otherTypes.checking) {
    return (
      <div role="status">
        <EmptyState
          title={`Looking for “${query.search}”`}
          description="Nothing under this tab. Checking our other listings."
        />
      </div>
    );
  }

  if (result.items.length === 0 && (group === "sold" || group === "de-listed")) {
    const rent = query.transaction === "rent";
    const label = group === "de-listed" ? "de-listed" : rent ? "leased" : "sold";
    return (
      <EmptyState
        title={`No ${label} homes to show`}
        description={`Our feed carries little ${label} history yet, so this list may be empty even in an active market.`}
        action={{
          label: rent ? "See homes for rent" : "See homes for sale",
          href: buildListingHref({ ...query, status: undefined, page: undefined, view: undefined }),
        }}
      />
    );
  }

  if (result.items.length === 0) {
    const rent = query.transaction === "rent";
    const place = citiesLabel(splitCities(query.city)) || query.search;
    const activeEmpty = backendStatusGroup(query.status) === "active" && Boolean(place);
    const hasFilters = hasActiveFilters(query);
    const both = query.transaction === "all";
    // A typed address / MLS® number may be the other kind (a rental while
    // For sale is on): offer the same search across sale and rent.
    const tx = query.transaction ?? "sale";
    const searchAllHref =
      query.search && (tx === "sale" || tx === "rent")
        ? buildListingHref({
            ...query,
            transaction: "all",
            priceMin: undefined,
            priceMax: undefined,
            page: undefined,
            view: undefined,
          })
        : null;

    const widenHref =
      query.priceMin || query.priceMax
        ? buildListingHref({
            ...query,
            priceMin: query.priceMin ? Math.max(0, Math.round(query.priceMin * 0.8)) : undefined,
            priceMax: query.priceMax ? Math.round(query.priceMax * 1.2) : undefined,
            page: undefined,
            view: undefined,
          })
        : null;

    if (hint && hintQuery) {
      const label = FILTER_GROUP_REMOVAL[hint.group]?.label ?? hint.group;
      return (
        <EmptyState
          title="No homes match all these filters"
          description={`The ${label} filter rules out every home. Without it, ${hint.wouldGive.toLocaleString("en-CA")} ${hint.wouldGive === 1 ? "home matches" : "homes match"}.`}
          action={{
            label: `Remove ${label} (${hint.wouldGive.toLocaleString("en-CA")})`,
            href: buildListingHref(hintQuery),
          }}
          secondaryAction={{
            label: "Clear filters",
            href: rent ? "/listings?transaction_type=rent" : "/listings?transaction_type=sale",
          }}
        />
      );
    }

    return (
      <EmptyState
        title={
          activeEmpty
            ? both
              ? `No homes for sale or rent${place ? ` matching “${place}”` : ""}`
              : rent
                ? `No homes for lease${place ? ` matching “${place}”` : ""}`
                : `No homes for sale${place ? ` matching “${place}”` : ""}`
            : "No homes match these filters"
        }
        description={
          activeEmpty
            ? isStaff
              ? "Try Sold or De-listed above, widen the price, or clear the search."
              : "Try Sold above, widen the price, or clear the search to browse more homes."
            : hasFilters
              ? "Try widening your price range, dropping bedrooms, or clearing filters."
              : "There are no listings in the catalogue right now."
        }
        action={
          searchAllHref
            ? { label: "Search all listings", href: searchAllHref }
            : hasFilters
              ? {
                  label: "Clear filters",
                  href: `/listings?transaction_type=${both ? "all" : rent ? "rent" : "sale"}`,
                }
              : undefined
        }
        secondaryAction={
          widenHref
            ? { label: "Widen price ±20%", href: widenHref }
            : query.bedsMin
              ? {
                  label: "Any bedrooms",
                  href: buildListingHref({
                    ...query,
                    bedsMin: undefined,
                    page: undefined,
                    view: undefined,
                  }),
                }
              : undefined
        }
      />
    );
  }

  const totalPages = Math.max(1, Math.ceil(result.total / PAGE_SIZE));
  const rangeStart = (page - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(page * PAGE_SIZE, result.total);
  return (
    <div className="space-y-6 sm:space-y-8" aria-busy={isFetching || undefined}>
      <div className="flex items-center justify-between gap-3 border-b border-line pb-3">
        <div className="min-w-0" aria-live="polite">
          <p className="truncate text-small font-semibold text-ink sm:text-body">
            {result.approximate ? "About " : ""}
            {result.total.toLocaleString("en-CA")}{" "}
            <span className="font-normal text-ink-muted">
              {result.total === 1 ? "home" : "homes"}
            </span>
          </p>
          <p className="mt-0.5 text-caption text-ink-muted">
            <span className="sm:hidden">
              {rangeStart}–{rangeEnd}
              {totalPages > 1 && ` · p. ${page}`}
            </span>
            <span className="hidden sm:inline">
              Showing {rangeStart.toLocaleString("en-CA")}–
              {rangeEnd.toLocaleString("en-CA")}
              {totalPages > 1 && (
                <>
                  {" "}
                  · Page {page.toLocaleString("en-CA")} of{" "}
                  {totalPages.toLocaleString("en-CA")}
                </>
              )}
            </span>
          </p>
        </div>
        <ViewToggle view={effectiveView} onChange={changeView} />
      </div>

      {result.soldLocked && !canViewSold(user) && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-control border border-line bg-surface-alt px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="text-caption text-ink">
            <span className="font-semibold">Sold prices are hidden.</span> MLS® rules require a free
            account before sold prices, dates and details can be shown.
          </p>
          <SoldUnlockButtons onUnlocked={() => void refetch()} />
        </div>
      )}

      {result.matches > result.total && !result.soldLocked && (
        <p role="status" className="rounded-control border border-line bg-surface-alt px-4 py-3 text-caption text-ink">
          {result.matches.toLocaleString("en-CA")} homes match. MLS® rules limit how many sold homes one search can
          list, so {result.total.toLocaleString("en-CA")} are shown. Narrow the area, price or dates to see others.
        </p>
      )}

      {result.truncated && !dismissTruncation && (
        <NoticeBanner onDismiss={() => setDismissTruncation(true)}>
          Property type is matched across the most recent 300 listings, so some
          older matches may not appear. Adding a city narrows the search.
        </NoticeBanner>
      )}

      {query.status && statusGroup(query.status) === "sold" && !dismissSoldNote && (
        <NoticeBanner onDismiss={() => setDismissSoldNote(true)}>
          {query.transaction === "rent"
            ? "Lease history in our feed is limited, so this list may not include every recent lease in the area."
            : "Sold history in our feed is limited, so this list may not include every recent sale in the area."}
        </NoticeBanner>
      )}

      <LayoutGroup id="listings-view">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={effectiveView}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            {effectiveView === "list" ? (
              <div className="space-y-4">
                {result.items.map((property, index) => (
                  <PropertyRow
                    key={property.id}
                    property={property}
                    priority={index < 3}
                    layout={morphing}
                  />
                ))}
              </div>
            ) : (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {result.items.map((property, index) => (
                  <PropertyCard
                    key={property.id}
                    property={property}
                    priority={index < 3}
                    layout={morphing}
                  />
                ))}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </LayoutGroup>

      <div className="space-y-3">
        <p className="text-center text-caption text-ink-muted">
          Showing {rangeStart.toLocaleString("en-CA")}–
          {rangeEnd.toLocaleString("en-CA")} of{" "}
          {result.total.toLocaleString("en-CA")}
        </p>
        <Pagination
          page={page}
          totalPages={totalPages}
          buildHref={(next) =>
            buildListingHref({ ...query, page: next, view: undefined })
          }
        />
        {group === "sold" ? <SoldDataNotice /> : null}
      </div>
    </div>
  );
}

function NoticeBanner({
  children,
  onDismiss,
}: {
  children: React.ReactNode;
  onDismiss: () => void;
}) {
  return (
    <p
      role="status"
      className="relative rounded-control border border-gold/30 bg-gold-soft py-3 pl-4 pr-10 text-caption text-ink"
    >
      {children}
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notice"
        className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-surface/60 hover:text-ink"
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M18 6 6 18M6 6l12 12"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>
      </button>
    </p>
  );
}

export { listingQueryFromSearch };
