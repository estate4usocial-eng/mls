"use client";

import { canViewSold } from "@/lib/sold/gate";
import {
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/Button";
import { usePendingNavigation, usePendingSearchParams } from "@/components/navigation/PendingNavigation";
import {
  FilterChipMenu,
  FilterChipOption,
  FilterMenuPanel,
} from "@/components/search/FilterChipMenu";
import { PriceRangeChip } from "@/components/search/PriceRangeChip";
import { SaveSearchButton } from "@/components/search/SaveSearchButton";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";
import { useIsClient } from "@/lib/hooks/useIsClient";
import { parseTransactionParam, withTransactionType } from "@/lib/queries/listingsSearch";
import { cn } from "@/lib/utils/cn";
import {
  KEYWORD_OPTIONS,
  matchKeywordOption,
  matchPropertyAgePreset,
  ownershipLabel,
} from "@/lib/search/listingFilterOptions";
import {
  DEFAULT_FILTER_SCHEMA,
  SALES_STAGE_OPTIONS,
  TRANSACTION_OPTIONS,
  transactionOptionsFor,
  allowedHomeTypes,
  isMlsTransaction,
  hasPriceFilter,
  isPriceAllowed,
  priceLabelForTransaction,
  priceOptionsForTransaction,
  type FilterSchema,
} from "@/lib/search/filterSchema";
import { useListingFacets } from "@/lib/queries/properties";
import { searchCopy } from "@/lib/search/searchCopy";
import { presetTokens, splitKeywords } from "@/components/search/KeywordPicker";
import { EVENT_OPTIONS } from "@/lib/search/filterGroups";
import {
  lotAcresSummary,
  parseLotAcres,
  parseStoreys,
  parseUnitFloors,
  parseUnits,
  storeysSummary,
  unitFloorSummary,
  unitsSummary,
} from "@/lib/search/mlsFilters";
import {
  LISTING_SORTS,
  RELEVANCE_SORT,
  type ListingTransaction,
} from "@/lib/types/domain";
import { formatNumber, formatPrice } from "@/lib/utils/format";
import { formatPostal, looksLikePostal, parsePostalList } from "@/lib/utils/postal";
import { matchKnownCity } from "@/lib/constants/cities";
import { areaByKey, joinCities, splitCities } from "@/lib/constants/areas";
import { rememberLastSearch } from "@/lib/personalize/lastSearch";
import { rememberPlace } from "@/lib/personalize/places";
import {
  listingsPathFor,
  parseListingSearch,
} from "@/lib/utils/searchParams";
import { STATUS_TABS } from "@/lib/utils/status";
import {
  FilterPanel,
  useTransactionFacets,
  mlsFacetsSearchKey,
  useNonMlsTabTotals,
  withTabCount,
} from "@/components/search/filterPanel/FilterPanel";
import {
  HOME_TYPE_TO_UI,
  hiddenUrlClears,
  paramGet,
  resolveHomeTypesFromParams,
  stageListingParams,
  ALL_KEYS,
  type Draft,
  type FilterKey,
} from "@/lib/search/panelDraft";

/**
 * Listings chrome: live search bar + Filters panel (dialog on md+, sheet on phone).
 * Panel edits are draft-only until Show homes; bar dropdowns update the URL live.
 */
export function ListingFilters({
  schema = DEFAULT_FILTER_SCHEMA,
}: {
  schema?: FilterSchema;
}) {
  const { navigate } = usePendingNavigation();
  const params = usePendingSearchParams();
  const { user, openAuth } = useAuth();
  const isClient = useIsClient();

  // The mobile Filters pill is fixed to the bottom of the screen; tell other
  // floating controls (scroll-to-top) how much room it takes so they sit above it.
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--mobile-filter-bar-height", "4.5rem");
    return () => {
      root.style.removeProperty("--mobile-filter-bar-height");
    };
  }, []);

  const urlQuery = paramGet(params, "search", "q");
  const [search, setSearch] = useState(urlQuery);
  const [sheetOpen, setSheetOpen] = useState(false);
  const debouncedSearch = useDebouncedValue(search, 400);
  const transaction = parseTransactionParam(params);
  // Inventory-wide facets (cached ~5 min) for precon / assignment: option
  // lists, range bounds and `available_fields` gating. MLS uses none.
  const appliedFacets = useTransactionFacets(transaction);

  const paramKey = params.toString();
  const [lastParamKey, setLastParamKey] = useState(paramKey);
  if (paramKey !== lastParamKey) {
    setLastParamKey(paramKey);
    setSearch(urlQuery);
  }

  // A bare /listings (old links, typed URL) shows For sale as the selected
  // Transaction type in the address bar too.
  useEffect(() => {
    // Same rule as the listings cache key (withTransactionType), so the results
    // already on screen stay matched to the rewritten URL.
    const url = new URL(window.location.href);
    if (url.pathname !== "/listings" || url.searchParams.get("transaction_type")) return;
    window.history.replaceState(window.history.state, "", `${url.pathname}?${withTransactionType(url.searchParams)}`);
  }, []);

  // Homepage "More Filters" lands with ?filters=open: open the panel once,
  // then drop the flag so refresh / back don't reopen it.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("filters") !== "open") return;
    const frame = window.requestAnimationFrame(() => {
      setSheetOpen(true);
      const url = new URL(window.location.href);
      url.searchParams.delete("filters");
      window.history.replaceState(null, "", `${url.pathname}${url.search}`);
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const update = (changes: Record<string, string | string[] | null>) => {
    const next = stageListingParams(params, changes);
    const nextQuery = parseListingSearch(next);
    rememberLastSearch(nextQuery);
    navigate(`${listingsPathFor(nextQuery.transaction)}?${next.toString()}`);
  };

  // Live search: apply after pause (skip while the sheet owns focus).
  useEffect(() => {
    if (sheetOpen) return;
    if (debouncedSearch === urlQuery) return;
    const term = debouncedSearch.trim();
    if (term && looksLikePostal(term)) {
      const codes = parsePostalList(
        `${paramGet(params, "postal_code", "postal")},${term}`,
      ).codes;
      update({ postal_code: codes.join(","), search: null, keywords: null });
      return;
    }
    const city = matchKnownCity(term);
    if (city) {
      rememberPlace(city);
      update({ city, search: null, keywords: null });
      return;
    }
    const keyword = matchKeywordOption(term);
    if (keyword) {
      update({ keywords: keyword.value, search: null });
      return;
    }
    update({ search: term || null });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- settle on debounced term only
  }, [debouncedSearch, sheetOpen, urlQuery]);

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    const term = search.trim();
    if (term && looksLikePostal(term)) {
      const codes = parsePostalList(
        `${paramGet(params, "postal_code", "postal")},${term}`,
      ).codes;
      update({ postal_code: codes.join(","), search: null, keywords: null });
      return;
    }
    const city = matchKnownCity(term);
    if (city) {
      rememberPlace(city);
      update({ city, search: null, keywords: null });
      return;
    }
    const keyword = matchKeywordOption(term);
    if (keyword) {
      update({ keywords: keyword.value, search: null });
      return;
    }
    update({ search: term || null });
  };

  const openSheet = () => setSheetOpen(true);

  const applyPanel = (next: URLSearchParams, draft: Draft) => {
    rememberPlace(draft.city.trim() || null);
    const nextQuery = parseListingSearch(next);
    rememberLastSearch(nextQuery);
    setSheetOpen(false);
    navigate(`${listingsPathFor(nextQuery.transaction)}?${next.toString()}`);
  };

  // Counts for the transaction dropdown: MLS tabs + precon/assignment totals.
  const appliedMlsFacets =
    useListingFacets(mlsFacetsSearchKey(paramKey), true).data ?? null;
  const nonMlsTabTotals = useNonMlsTabTotals();

  const legacyRent = params.get("type") === "Rental";
  /** Tablet / desktop → centered dialog; phones → side sheet. */
  const activeHomeTypes = resolveHomeTypesFromParams(params);
  const appliedAge = matchPropertyAgePreset(
    Number(params.get("year_built_min")) || null,
    Number(params.get("year_built_max")) || null,
  );
  const appliedKeys = ALL_KEYS.filter((key) => {
    if (!params.get(key)) return false;
    if (key === "type" && legacyRent) return false;
    if (key === "type" && params.get("home_type")) return false;
    if (key === "beds_min" && params.get("bedrooms")) return false;
    if (key === "baths_min" && params.get("bathrooms")) return false;
    if (key === "transaction_type" && params.get("transaction_type") === "sale") return false;
    // Age presets may set both bounds — keep a single pill (prefer min).
    if (key === "year_built_max" && appliedAge && params.get("year_built_min")) return false;
    // Livestream wins — don't double-count an open-house flag beside it.
    if (key === "has_open_house" && params.get("has_livestream")) return false;
    if (key === "status") {
      const status = (params.get("status") ?? "").toLowerCase();
      if (transaction === "sold" && status === "sold") return false;
      if ((transaction === "all" || transaction === "sale" || transaction === "rent") && status === "active") {
        return false;
      }
    }
    return true;
  });
  const barKeys = new Set([
    "transaction_type",
    "price_min",
    "price_max",
    "bedrooms",
    "bathrooms",
    "beds_min",
    "baths_min",
    "search",
    "sort",
    "has_open_house",
    "has_livestream",
  ]);
  const sheetFilterCount = appliedKeys.filter((key) => !barKeys.has(key)).length;
  /** Phones hide the chip rail — badge counts every active filter except free-text search. */
  const mobileFilterCount = appliedKeys.filter((key) => key !== "search").length;

  const priceMin = paramGet(params, "price_min", "priceMin");
  const priceMax = paramGet(params, "price_max", "priceMax");
  const beds = paramGet(params, "bedrooms", "beds_min", "beds");
  const baths = paramGet(params, "bathrooms", "baths_min", "baths");
  const priceOptions = priceOptionsForTransaction(schema, transaction);
  const bedOptions = schema.option_sets.bedrooms;
  const bathOptions = schema.option_sets.bathrooms;
  const hasSemantic = Boolean(paramGet(params, "semantic", "ai"));
  // "All" mixes sale prices and monthly rents, so it has no price sorts.
  const transactionSorts = hasPriceFilter(transaction)
    ? LISTING_SORTS
    : LISTING_SORTS.filter((option) => !option.value.startsWith("price"));
  const sortOptions = hasSemantic ? [RELEVANCE_SORT, ...transactionSorts] : transactionSorts;
  const sortValue =
    params.get("sort") ?? (hasSemantic ? RELEVANCE_SORT.value : "newest");

  const applyTransaction = (next: ListingTransaction) => {
    const currentMin = priceMin ? Number(priceMin) : undefined;
    const currentMax = priceMax ? Number(priceMax) : undefined;
    const keepMin = isPriceAllowed(schema, next, currentMin);
    const keepMax = isPriceAllowed(schema, next, currentMax);
    update({
      transaction_type: next === "sale" ? null : next,
      type: null,
      home_type: (() => {
        if (legacyRent) return null;
        const types = isMlsTransaction(next)
          ? activeHomeTypes
          : allowedHomeTypes(schema, next, activeHomeTypes);
        return types.length ? types : null;
      })(),
      price_min: keepMin ? priceMin || null : null,
      price_max: keepMax ? priceMax || null : null,
      ...(!hasPriceFilter(next) && (params.get("sort") ?? "").startsWith("price") ? { sort: null } : {}),
      status: null,
      has_open_house:
        !isMlsTransaction(next) || next === "sold" || paramGet(params, "has_livestream")
          ? null
          : paramGet(params, "has_open_house") || null,
      has_livestream:
        !isMlsTransaction(next) || next === "sold"
          ? null
          : paramGet(params, "has_livestream") || null,
      sold_within_days: next === "sold" ? paramGet(params, "sold_within_days") || null : null,
      listed_since:
        next === "sold" || !isMlsTransaction(next)
          ? null
          : paramGet(params, "listed_since") || null,
      sales_stage: next === "precon" ? paramGet(params, "sales_stage") || null : null,
      developer_name: next === "precon" ? paramGet(params, "developer_name") || null : null,
      precon_property:
        next === "assignment" ? paramGet(params, "precon_property") || null : null,
      // Facets for `next` are not loaded yet — gate on the schema alone here;
      // the panel re-gates on `available_fields` once they arrive.
      ...hiddenUrlClears(schema, next, activeHomeTypes),
    });
  };

  const setTransaction = (next: ListingTransaction) => {
    if (next === transaction) return;
    if (next === "sold" && !canViewSold(user)) {
      openAuth("login", () => applyTransaction("sold"));
      return;
    }
    applyTransaction(next);
  };

  const postalCodes = parsePostalList(paramGet(params, "postal_code", "postal")).codes;
  const removePostal = (code: string) =>
    update({
      postal_code: postalCodes.filter((c) => c !== code).join(",") || null,
    });

  const listingQuery = parseListingSearch(params);
  const transactionLabel =
    TRANSACTION_OPTIONS.find((option) => option.value === transaction)?.label ?? "For sale";
  const sortLabel =
    sortOptions.find((option) => option.value === sortValue)?.label ?? "Newest";
  const bedsActive = Boolean(beds);
  const bathsActive = Boolean(baths);
  const defaultSort = hasSemantic ? RELEVANCE_SORT.value : "newest";
  const sortActive = sortValue !== defaultSort;
  const eventsValue = paramGet(params, "has_livestream")
    ? "livestream"
    : paramGet(params, "has_open_house")
      ? "openHouse"
      : "";
  const eventsLabel = eventsValue
    ? (EVENT_OPTIONS.find((option) => option.value === eventsValue)?.label ?? "Any")
    : "Any";
  const eventsActive = Boolean(eventsValue);

  return (
    <div className="space-y-3">
      {/* Search + Filters/Save on small screens; facet chips from md up. */}
      <div className="flex items-center gap-2">
        <form
          onSubmit={submitSearch}
          className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-control border border-line bg-surface pl-3.5 pr-1.5 shadow-card transition-colors focus-within:border-navy/35 focus-within:ring-navy/10 sm:h-13 sm:pl-4 sm:pr-2"
        >
          <SearchGlyph className="shrink-0 text-ink-muted" />
          <label htmlFor="listing-search-input" className="sr-only">
            {searchCopy(transaction).label}
          </label>
          <input
            id="listing-search-input"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={searchCopy(transaction).placeholder}
            className="min-w-0 flex-1 bg-transparent text-small text-ink outline-none placeholder:text-ink-subtle"
            autoComplete="off"
          />
          <Button
            type="submit"
            variant="primary"
            size="sm"
            aria-label="Search"
            className="h-9 w-9 shrink-0 px-0 sm:h-10 sm:w-auto sm:px-5 sm:text-small"
          >
            <SearchGlyph className="h-5 w-5 sm:hidden" />
            <span className="hidden sm:inline">Search</span>
          </Button>
        </form>

      </div>

      {/* Facet rail — tablet/desktop only; phones use the Filters sheet.
          No overflow-x here: it clips absolute menus on mid-width screens. */}
      <div className="hidden items-start gap-2 md:flex">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <FilterChipMenu
              id="bar-transaction"
              label="Transaction type"
              prefix="Type"
              display={transactionLabel}
              active
            >
              {(close) => (
                <FilterMenuPanel title="Transaction">
                  {transactionOptionsFor(transaction).map((option) => (
                    <FilterChipOption
                      key={option.value}
                      selected={transaction === option.value}
                      onClick={() => {
                        setTransaction(option.value);
                        close();
                      }}
                    >
                      {withTabCount(
                        option.label,
                        option.value,
                        appliedMlsFacets,
                        nonMlsTabTotals,
                      )}
                    </FilterChipOption>
                  ))}
                </FilterMenuPanel>
              )}
            </FilterChipMenu>

            {/* Signed out, sold prices are hidden, so there is no sold price filter. */}
            {hasPriceFilter(transaction) && !(transaction === "sold" && !canViewSold(user)) ? (
              <PriceRangeChip
                id="bar-price"
                priceLabel={priceLabelForTransaction(schema, transaction)}
                min={priceMin}
                max={priceMax}
                options={priceOptions}
                onChange={({ min, max }) =>
                  update({ price_min: min, price_max: max })
                }
              />
            ) : null}

            <FilterChipMenu
              id="bar-beds"
              label="Bedrooms"
              prefix="Beds"
              display={bedsActive ? `${beds}+` : "Any"}
              active={bedsActive}
            >
              {(close) => (
                <FilterMenuPanel title="Bedrooms">
                  <FilterChipOption
                    selected={!beds}
                    onClick={() => {
                      update({ bedrooms: null, beds_min: null });
                      close();
                    }}
                  >
                    Any
                  </FilterChipOption>
                  {bedOptions.map((n) => (
                    <FilterChipOption
                      key={n}
                      selected={beds === String(n)}
                      onClick={() => {
                        const value = String(n);
                        update({ bedrooms: value, beds_min: value });
                        close();
                      }}
                    >
                      {n}+ bedrooms
                    </FilterChipOption>
                  ))}
                </FilterMenuPanel>
              )}
            </FilterChipMenu>

            <FilterChipMenu
              id="bar-baths"
              label="Bathrooms"
              prefix="Baths"
              display={bathsActive ? `${baths}+` : "Any"}
              active={bathsActive}
            >
              {(close) => (
                <FilterMenuPanel title="Bathrooms">
                  <FilterChipOption
                    selected={!baths}
                    onClick={() => {
                      update({ bathrooms: null, baths_min: null });
                      close();
                    }}
                  >
                    Any
                  </FilterChipOption>
                  {bathOptions.map((n) => (
                    <FilterChipOption
                      key={n}
                      selected={baths === String(n)}
                      onClick={() => {
                        const value = String(n);
                        update({ bathrooms: value, baths_min: value });
                        close();
                      }}
                    >
                      {n}+ bathrooms
                    </FilterChipOption>
                  ))}
                </FilterMenuPanel>
              )}
            </FilterChipMenu>

            {isMlsTransaction(transaction) && transaction !== "sold" ? (
              <FilterChipMenu
                id="bar-events"
                label="Events"
                prefix="Events"
                display={eventsLabel}
                active={eventsActive}
              >
                {(close) => (
                  <FilterMenuPanel title="Events">
                    {EVENT_OPTIONS.map((option) => (
                      <FilterChipOption
                        key={option.value || "any"}
                        selected={eventsValue === option.value}
                        onClick={() => {
                          update({
                            has_open_house: option.value === "openHouse" ? "1" : null,
                            has_livestream: option.value === "livestream" ? "1" : null,
                          });
                          close();
                        }}
                      >
                        {option.label}
                      </FilterChipOption>
                    ))}
                  </FilterMenuPanel>
                )}
              </FilterChipMenu>
            ) : null}

            <FilterChipMenu
              id="bar-sort"
              label="Sort listings"
              prefix="Sort"
              display={sortLabel}
              active={sortActive}
            >
              {(close) => (
                <FilterMenuPanel title="Sort by">
                  {sortOptions.map((option) => (
                    <FilterChipOption
                      key={option.value}
                      selected={sortValue === option.value}
                      onClick={() => {
                        update({ sort: option.value });
                        close();
                      }}
                    >
                      {option.label}
                    </FilterChipOption>
                  ))}
                </FilterMenuPanel>
              )}
            </FilterChipMenu>

            <button
              type="button"
              aria-label="More filters"
              aria-expanded={sheetOpen}
              aria-controls="listing-filter-sheet"
              onClick={openSheet}
              className={cn(
                "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-control border px-3 text-caption font-medium transition-colors sm:h-10 sm:px-3.5 sm:text-small",
                sheetFilterCount > 0
                  ? "border-navy/40 bg-navy-tint text-navy shadow-sm"
                  : "border-line bg-surface text-ink-soft hover:border-navy/40 hover:text-navy",
              )}
            >
              <FilterIcon />
              <span>More</span>
              {sheetFilterCount > 0 && (
                <span className="inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-navy px-1 text-[10px] font-semibold text-white">
                  {sheetFilterCount}
                </span>
              )}
            </button>
        </div>

        <SaveSearchButton query={listingQuery} variant="quiet" />
      </div>

      {/* Advanced/applied chips — bar facets already read as active chips above. */}
      {(sheetFilterCount > 0 ||
        postalCodes.length > 0 ||
        appliedKeys.some((key) => !barKeys.has(key))) && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-caption text-ink-muted">Applied:</span>
          {postalCodes.map((code) => (
            <FilterPill
              key={`postal-${code}`}
              label={formatPostal(code)}
              icon={<PinIcon />}
              onRemove={() => removePostal(code)}
            />
          ))}
          {activeHomeTypes.map((homeType) => (
            <FilterPill
              key={`home-${homeType}`}
              label={HOME_TYPE_TO_UI[homeType] ?? homeType}
              onRemove={() => {
                const next = activeHomeTypes.filter((value) => value !== homeType);
                update({
                  type: null,
                  home_type: next.length ? next : null,
                  // Precon / assignment: drop only fields that stop being visible.
                  ...(isMlsTransaction(transaction)
                    ? {}
                    : hiddenUrlClears(
                        schema,
                        transaction,
                        next,
                        appliedFacets?.availableFields,
                      )),
                });
              }}
            />
          ))}
          {/* One pill per chosen city, so each can be dropped on its own. */}
          {splitCities(params.get("city")).map((name, _index, all) => (
            <FilterPill
              key={`city-${name}`}
              label={name}
              icon={<PinIcon />}
              onRemove={() => update({ city: joinCities(all.filter((item) => item !== name)) || null })}
            />
          ))}
          {appliedKeys
            .filter((key) => {
              if (
                key === "city" ||
                key === "postal_code" ||
                key === "home_type" ||
                key === "type" ||
                barKeys.has(key)
              ) {
                return false;
              }
              if (key === "stories_max" && params.get("stories_min")) return false;
              return true;
            })
            .map((key) => (
              <FilterPill
                key={key}
                label={pillLabel(key, params)}
                onRemove={() =>
                  update(
                    key === "poly"
                      ? { poly: null, school: null, schoolKm: null, schoolBoundary: null }
                      : key === "semantic"
                        ? { semantic: null, sort: null }
                        : key === "stories_min" && params.get("stories_max")
                          ? { stories_min: null, stories_max: null }
                          : key === "year_built_min" && appliedAge
                            ? { year_built_min: null, year_built_max: null }
                            : key === "year_built_max" && appliedAge
                              ? { year_built_min: null, year_built_max: null }
                              : { [key]: null },
                  )
                }
              />
            ))}
          <button
            type="button"
            onClick={() =>
              navigate(
                `${listingsPathFor(transaction)}?transaction_type=${transaction}`,
              )
            }
            className="text-caption font-medium text-ink-muted underline underline-offset-2 transition-colors hover:text-ink"
          >
            Clear all
          </button>
        </div>
      )}

      <FilterPanel
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        params={params}
        onApply={applyPanel}
        schema={schema}
        idBase="listing"
        aiCurrent={listingQuery}
      />

      {/* Portal out of sticky/blur so position:fixed binds to the viewport. */}
      {isClient &&
        createPortal(
          <div
            className={cn(
              "fixed inset-x-0 z-[110] px-4 md:hidden",
              "bottom-[max(0.75rem,calc(env(safe-area-inset-bottom)+0.5rem+var(--compare-tray-height,0px)))]",
            )}
          >
            <div className="mx-auto flex max-w-lg items-center gap-2 rounded-full border border-line bg-surface p-1.5 shadow-pop">
              <button
                type="button"
                onClick={openSheet}
                className={cn(
                  "relative inline-flex h-11 min-h-11 flex-1 items-center justify-center gap-2 rounded-full text-small font-semibold transition-colors",
                  mobileFilterCount > 0
                    ? "bg-navy text-white"
                    : "bg-navy-tint text-navy hover:bg-navy hover:text-white",
                )}
              >
                <FilterIcon />
                Filters
                {mobileFilterCount > 0 && (
                  <span className="inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-white/20 px-1 text-[10px]">
                    {mobileFilterCount}
                  </span>
                )}
              </button>
              <SaveSearchButton
                query={listingQuery}
                variant="quiet"
                className="h-11 w-11 min-h-11 border-0 bg-transparent sm:h-11 sm:w-11 sm:px-0 [&>span]:hidden"
              />
              <a
                href={
                  (() => {
                    const mapQuery = new URLSearchParams(params.toString());
                    mapQuery.delete("view");
                    mapQuery.delete("page");
                    const qs = mapQuery.toString();
                    return qs ? `/map-search?${qs}` : "/map-search";
                  })()
                }
                className="inline-flex h-11 w-11 min-h-11 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-surface-alt hover:text-navy"
                aria-label="Map search"
              >
                <MapDockIcon />
              </a>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

function MapDockIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <path
        d="M2.5 4.5 6.5 2.75l5 2 4-1.75v10l-4 1.75-5-2-4 1.75v-10Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M6.5 2.75v10M11.5 4.75v10" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function keywordPillLabel(value: string): string {
  const tokens = splitKeywords(value).map((token) => token.toLowerCase());
  const lower = new Set(tokens);
  const presets = KEYWORD_OPTIONS.filter((option) =>
    presetTokens(option).every((token) => lower.has(token)),
  );
  const covered = new Set(presets.flatMap(presetTokens));
  const labels = [
    ...presets.map((option) => option.label),
    ...splitKeywords(value).filter((token) => !covered.has(token.toLowerCase())),
  ];
  if (labels.length <= 2) return labels.join(", ");
  return `Keywords: ${labels[0]} +${labels.length - 1}`;
}

function pillLabel(key: FilterKey, params: URLSearchParams): string {
  const value = params.get(key) ?? "";
  switch (key) {
    case "semantic":
      return `Like: ${value}`;
    case "search":
      return `"${value}"`;
    case "transaction_type":
      return (
        TRANSACTION_OPTIONS.find((option) => option.value === value)?.label ?? value
      );
    case "sales_stage":
      return (
        SALES_STAGE_OPTIONS.find((option) => option.value === value)?.label ??
        `Stage: ${value}`
      );
    case "developer_name":
    case "builder_name":
    case "neighbourhood":
      return value;
    case "occupancy_year_min": {
      const max = params.get("occupancy_year_max");
      return max ? `Occupancy ${value}-${max}` : `Occupancy ${value}+`;
    }
    case "occupancy_year_max": {
      const min = params.get("occupancy_year_min");
      return min ? `Occupancy ${min}-${value}` : `Occupancy by ${value}`;
    }
    case "has_parking":
      return "Parking";
    case "has_locker":
      return "Locker";
    case "lot_size_min":
      return `Lot ${formatNumber(Number(value))}+ sq ft`;
    case "lot_size_max":
      return `Lot up to ${formatNumber(Number(value))} sq ft`;
    case "precon_property":
      return `Project #${value}`;
    case "home_type": {
      const types = params
        .getAll("home_type")
        .flatMap((entry) => entry.split(","))
        .map((entry) => entry.trim().toLowerCase())
        .filter(Boolean);
      const unique = Array.from(new Set(types));
      if (!unique.length) return value;
      return unique.map((entry) => HOME_TYPE_TO_UI[entry] ?? entry).join(", ");
    }
    case "bedrooms":
    case "beds_min":
      return `${value}+ beds`;
    case "bathrooms":
    case "baths_min":
      return `${value}+ baths`;
    case "sold_within_days":
      return `Sold in last ${value} days`;
    case "garages_min":
      return `${value}+ garage`;
    case "stories_min": {
      const max = params.get("stories_max");
      return max ? `Floors: ${value}-${max}` : `At least ${value} floors`;
    }
    case "basement": {
      const labels: Record<string, string> = {
        yes: "Has basement",
        finished: "Finished basement",
        unfinished: "Unfinished basement",
        apartment: "Basement apartment",
        none: "No basement",
      };
      return labels[value] ?? `Basement: ${value}`;
    }
    case "year_built_min": {
      const age = matchPropertyAgePreset(
        Number(params.get("year_built_min")) || null,
        Number(params.get("year_built_max")) || null,
      );
      if (age) return `Age: ${age.label}`;
      return `Built ${value}+`;
    }
    case "year_built_max": {
      const age = matchPropertyAgePreset(
        Number(params.get("year_built_min")) || null,
        Number(params.get("year_built_max")) || null,
      );
      if (age) return `Age: ${age.label}`;
      return `Built ${value} or earlier`;
    }
    case "stories_max": {
      const min = params.get("stories_min");
      return min ? `Floors: ${min}-${value}` : `Up to ${value} floors`;
    }
    case "maintenance_fee_min":
      return `Fees from ${formatPrice(Number(value))}/mo`;
    case "maintenance_fee_max":
      return `Fees up to ${formatPrice(Number(value))}/mo`;
    case "listed_since":
      return `Listed since ${value}`;
    case "structure_type":
      return `Building: ${value}`;
    case "common_interest":
      return `Ownership: ${ownershipLabel(value)}`;
    case "keywords":
      return keywordPillLabel(value);
    case "sqft_min":
      return `${formatNumber(Number(value))}+ sq ft`;
    case "sqft_max":
      return `Up to ${formatNumber(Number(value))} sq ft`;
    case "status": {
      const tab = STATUS_TABS.find((t) => t.param.toLowerCase() === value.toLowerCase());
      return tab?.label ?? value;
    }
    case "price_min":
      return `Min ${formatPrice(Number(value))}`;
    case "price_max":
      return `Max ${formatPrice(Number(value))}`;
    case "has_open_house":
      return "Open houses only";
    case "has_livestream":
      return "Livestreams only";
    case "poly": {
      const school = params.get("school")?.trim();
      if (!school) return "Drawn area";
      if (params.get("schoolBoundary") === "1") return `Boundary · ${school}`;
      const km = params.get("schoolKm")?.trim();
      return km ? `Near ${school} (${km} km)` : `Near ${school}`;
    }
    case "storeys":
      return storeysSummary(parseStoreys([value])) ?? value;
    case "unit_floor":
      return unitFloorSummary(parseUnitFloors([value])) ?? value;
    case "units":
      return unitsSummary(parseUnits([value])) ?? value;
    case "lot_acres":
      return lotAcresSummary(parseLotAcres([value])) ?? value;
    case "area":
      return areaByKey(value)?.label ?? value;
    default:
      return value;
  }
}

function SearchGlyph({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      className={cn("h-4 w-4 shrink-0", className)}
    >
      <circle cx="9" cy="9" r="6" stroke="currentColor" strokeWidth="1.8" />
      <path d="M16 16l-3-3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function FilterIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 6h16M7 12h10M10 18h4"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function PinIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 18 18" fill="none" aria-hidden="true" className="text-ink-muted">
      <path
        d="M9 16.5s5.25-4.5 5.25-9a5.25 5.25 0 1 0-10.5 0c0 4.5 5.25 9 5.25 9Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="9" cy="7.5" r="1.9" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function FilterPill({
  label,
  icon,
  onRemove,
}: {
  label: string;
  icon?: ReactNode;
  onRemove: () => void;
}) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-line bg-surface py-1 pl-3 pr-1 text-caption text-ink">
      {icon}
      {label}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove filter ${label}`}
        className="flex h-5 w-5 items-center justify-center rounded-full text-ink-subtle transition-colors hover:bg-surface-alt hover:text-ink"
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
    </span>
  );
}
