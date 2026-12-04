"use client";

import {
  useEffect,
  useState,
  type Dispatch,
  type FormEvent,
  type ReactNode,
  type SetStateAction,
} from "react";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/Button";
import {
  ChipToggle,
  Field,
  Input,
  NumericInput,
  SearchInput,
  Select,
} from "@/components/ui/Field";
import { AiSearchBox } from "@/components/search/AiSearchBox";
import { SaveSearchButton } from "@/components/search/SaveSearchButton";
import { Modal } from "@/components/ui/Modal";
import { SideSheet } from "@/components/ui/SideSheet";
import { Tabs } from "@/components/ui/Tabs";
import { useMediaQuery } from "@/lib/hooks/useMediaQuery";
import {
  DEFAULT_FILTER_SCHEMA,
  SALES_STAGE_OPTIONS,
  TRANSACTION_OPTIONS,
  isMlsTransaction,
  isPriceAllowed,
  allowedHomeTypes,
  isHomeTypeKey,
  isPropertyTypeApplicable,
  panelVisibleFields,
  supportedPropertyTypesFor,
  priceLabelForTransaction,
  priceOptionsForTransaction,
  type FilterSchema,
  type SheetFieldKey,
} from "@/lib/search/filterSchema";
import { FilterGroups } from "@/components/search/FilterGroups";
import { KeywordPicker, splitKeywords } from "@/components/search/KeywordPicker";
import { HOME_TYPE_PARAM } from "@/lib/api/properties";
import {
  EVENT_OPTIONS,
  summarizeFilterField,
  type FilterSummaryValues,
} from "@/lib/search/filterGroups";
import {
  LISTING_SORTS,
  RELEVANCE_SORT,
  type HomeTypeKey,
  type ListingQuery,
  type ListingSort,
  type ListingTransaction,
} from "@/lib/types/domain";
import {
  OWNERSHIP_OPTIONS,
  PROPERTY_AGE_OPTIONS,
  matchPropertyAgePreset,
  propertyAgeToYears,
  type PropertyAgeId,
} from "@/lib/search/listingFilterOptions";
import { formatPrice } from "@/lib/utils/format";
import { formatPostal, looksLikePostal, parsePostalList } from "@/lib/utils/postal";

/**
 * Map search filters — same panel UX as listings: Filters | AI Search pills,
 * draft-until-Show-homes, dialog on md+, sheet on phone.
 */

const BED_OPTIONS = DEFAULT_FILTER_SCHEMA.option_sets.bedrooms;
const BATH_OPTIONS = DEFAULT_FILTER_SCHEMA.option_sets.bathrooms;
const GARAGE_OPTIONS = [1, 2, 3];
const FLOOR_OPTIONS = [1, 2, 3];
const BASEMENT_OPTIONS: Array<{ value: "" | NonNullable<ListingQuery["basement"]>; label: string }> = [
  { value: "", label: "Any" },
  { value: "yes", label: "Yes" },
  { value: "finished", label: "Finished" },
  { value: "unfinished", label: "Unfinished" },
  { value: "apartment", label: "Apartment / walk-out" },
];

const HOME_TYPE_LABELS: Record<HomeTypeKey, string> = {
  detached: "Detached",
  semi: "Semi-Detached",
  townhouse: "Townhome",
  condo: "Condo",
};

type OnQueryChange = (next: ListingQuery) => void;
type PanelTab = "filters" | "ai";

interface Draft {
  search: string;
  transaction: ListingTransaction;
  priceMin: string;
  priceMax: string;
  city: string;
  postal: string;
  beds: string;
  baths: string;
  /** Backend home-type keys (detached, semi, townhouse, condo). */
  homeTypes: string[];
  sort: string;
  sqftMin: string;
  sqftMax: string;
  garages: string;
  floors: string;
  floorsMax: string;
  lotSizeMin: string;
  lotSizeMax: string;
  basement: string;
  yearBuiltMin: string;
  yearBuiltMax: string;
  status: string;
  salesStage: string;
  developerName: string;
  preconProperty: string;
  neighbourhood: string;
  builderName: string;
  occupancyYearMin: string;
  occupancyYearMax: string;
  hasParking: string;
  hasLocker: string;
  /** Comma-separated, same as the `keywords` URL param. */
  keywords: string;
  feeMin: string;
  feeMax: string;
  ownership: string;
  /** "" | openHouse | livestream — sale/rent only. */
  event: string;
}

const str = (value: number | undefined) => (value ? String(value) : "");
const num = (value: string) => (value ? Number(value) : undefined);

function postalDraft(codes: string[] | undefined): string {
  return (codes ?? []).map(formatPostal).join(", ");
}

/** Home types from the query; a legacy single `type` maps onto its key. */
function homeTypesFromQuery(query: ListingQuery): string[] {
  if (query.homeTypes?.length) return query.homeTypes.filter(isHomeTypeKey);
  const fromType = query.type ? HOME_TYPE_PARAM[query.type] : undefined;
  return fromType && isHomeTypeKey(fromType) ? [fromType] : [];
}

function draftFromQuery(query: ListingQuery): Draft {
  const hasSemantic = Boolean(query.semantic);
  return {
    search: query.search ?? "",
    transaction: query.transaction ?? "sale",
    priceMin: str(query.priceMin),
    priceMax: str(query.priceMax),
    city: query.city ?? "",
    postal: postalDraft(query.postalCodes),
    beds: str(query.bedsMin),
    baths: str(query.bathsMin),
    homeTypes: homeTypesFromQuery(query),
    sort: query.sort ?? (hasSemantic ? RELEVANCE_SORT.value : "newest"),
    sqftMin: str(query.sqftMin),
    sqftMax: str(query.sqftMax),
    garages: str(query.garagesMin),
    floors: str(query.storiesMin),
    floorsMax: str(query.storiesMax),
    lotSizeMin: str(query.lotSizeMin),
    lotSizeMax: str(query.lotSizeMax),
    basement: query.basement ?? "",
    yearBuiltMin: str(query.yearBuiltMin),
    yearBuiltMax: str(query.yearBuiltMax),
    status: query.status ?? "",
    salesStage: query.salesStage ?? "",
    developerName: query.developerName ?? "",
    preconProperty: query.preconPropertyId ? String(query.preconPropertyId) : "",
    neighbourhood: query.neighbourhood ?? "",
    builderName: query.builderName ?? "",
    occupancyYearMin: str(query.occupancyYearMin),
    occupancyYearMax: str(query.occupancyYearMax),
    hasParking: query.hasParking ? "1" : "",
    hasLocker: query.hasLocker ? "1" : "",
    keywords: (query.keywords ?? []).join(","),
    feeMin: str(query.feeMin),
    feeMax: str(query.feeMax),
    ownership: query.ownership ?? "",
    event: query.livestream ? "livestream" : query.openHouse ? "openHouse" : "",
  };
}

function emptyDraft(transaction: ListingTransaction = "sale"): Draft {
  return {
    search: "",
    transaction,
    priceMin: "",
    priceMax: "",
    city: "",
    postal: "",
    beds: "",
    baths: "",
    homeTypes: [],
    sort: "newest",
    sqftMin: "",
    sqftMax: "",
    garages: "",
    floors: "",
    floorsMax: "",
    lotSizeMin: "",
    lotSizeMax: "",
    basement: "",
    yearBuiltMin: "",
    yearBuiltMax: "",
    status: "",
    salesStage: "",
    developerName: "",
    preconProperty: "",
    neighbourhood: "",
    builderName: "",
    occupancyYearMin: "",
    occupancyYearMax: "",
    hasParking: "",
    hasLocker: "",
    keywords: "",
    feeMin: "",
    feeMax: "",
    ownership: "",
    event: "",
  };
}

function sameDraft(a: Draft, b: Draft) {
  // homeTypes is an array; compare every field by value.
  return (Object.keys(a) as Array<keyof Draft>).every(
    (key) => String(a[key]) === String(b[key]),
  );
}

function orderedRange(lo: string, hi: string): [number | undefined, number | undefined] {
  const min = num(lo);
  const max = num(hi);
  return min !== undefined && max !== undefined && min > max ? [max, min] : [min, max];
}

function countSheetFilters(query: ListingQuery): number {
  return [
    query.search,
    query.semantic,
    query.type,
    query.homeTypes?.length,
    query.transaction && query.transaction !== "sale" ? query.transaction : null,
    query.salesStage,
    query.developerName,
    query.preconPropertyId,
    query.priceMin,
    query.priceMax,
    query.city,
    ...(query.postalCodes ?? []),
    query.bedsMin,
    query.bathsMin,
    query.sqftMin,
    query.sqftMax,
    query.garagesMin,
    query.storiesMin,
    query.storiesMax,
    query.lotSizeMin,
    query.lotSizeMax,
    query.basement,
    query.yearBuiltMin,
    query.yearBuiltMax,
    query.status,
    query.openHouse,
    query.livestream,
    query.neighbourhood,
    query.builderName,
    query.occupancyYearMin,
    query.occupancyYearMax,
    query.hasParking,
    query.hasLocker,
    query.keywords?.length,
    query.feeMin,
    query.feeMax,
    query.ownership,
    query.polygon?.length,
  ].filter(Boolean).length;
}

/** Compact Filters control for the map sidebar header — sheet holds the rest. */
export function MapFilters({
  query,
  onChange,
  onOpenChange,
}: {
  query: ListingQuery;
  onChange: OnQueryChange;
  /** Lets the map collapse the listings sheet while filters are open. */
  onOpenChange?: (open: boolean) => void;
}) {
  const schema = DEFAULT_FILTER_SCHEMA;
  const { user, openAuth } = useAuth();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [panelTab, setPanelTab] = useState<PanelTab>("filters");
  const [draft, setDraft] = useState<Draft>(() => draftFromQuery(query));
  const [postalError, setPostalError] = useState<string | null>(null);

  const queryKey = [
    query.search,
    query.transaction,
    query.type,
    query.sort,
    query.semantic,
    query.priceMin,
    query.priceMax,
    query.city,
    query.postalCodes?.join(","),
    query.bedsMin,
    query.bathsMin,
    query.sqftMin,
    query.sqftMax,
    query.garagesMin,
    query.storiesMin,
    query.basement,
    query.yearBuiltMin,
    query.yearBuiltMax,
    query.status,
    query.openHouse,
    query.livestream,
    query.homeTypes?.join(","),
    query.storiesMax,
    query.lotSizeMin,
    query.lotSizeMax,
    query.neighbourhood,
    query.builderName,
    query.occupancyYearMin,
    query.occupancyYearMax,
    query.hasParking,
    query.hasLocker,
    query.keywords?.join(","),
    query.feeMin,
    query.feeMax,
    query.ownership,
    query.salesStage,
    query.developerName,
    query.preconPropertyId,
  ].join("|");
  const [lastQueryKey, setLastQueryKey] = useState(queryKey);
  if (queryKey !== lastQueryKey) {
    setLastQueryKey(queryKey);
    if (!sheetOpen) setDraft(draftFromQuery(query));
    setPostalError(null);
  }

  const useDialog = useMediaQuery("(min-width: 768px)");
  const baseline = draftFromQuery(query);
  const dirty = !sameDraft(draft, baseline);
  const sheetFilterCount = countSheetFilters(query);
  const draftPriceOptions = priceOptionsForTransaction(schema, draft.transaction);
  const draftSortOptions =
    query.semantic || draft.sort === RELEVANCE_SORT.value
      ? [RELEVANCE_SORT, ...LISTING_SORTS]
      : LISTING_SORTS;

  useEffect(() => {
    if (!sheetOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setDraft(draftFromQuery(query));
      setPanelTab("filters");
      setPostalError(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [sheetOpen, query]);

  const openSheet = () => {
    setDraft(draftFromQuery(query));
    setPanelTab("filters");
    setPostalError(null);
    setSheetOpen(true);
    onOpenChange?.(true);
  };

  const closeSheet = () => {
    setDraft(draftFromQuery(query));
    setPanelTab("filters");
    setPostalError(null);
    setSheetOpen(false);
    onOpenChange?.(false);
  };

  const setDraftTransaction = (next: ListingTransaction) => {
    if (next === "sold" && !user) {
      openAuth("login", () => {
        setDraft((current) => ({
          ...current,
          transaction: "sold",
          status: "Sold",
          event: "",
        }));
      });
      return;
    }
    setDraft((current) => {
      if (current.transaction === next) return current;
      const keepMin = isPriceAllowed(
        schema,
        next,
        current.priceMin ? Number(current.priceMin) : undefined,
      );
      const keepMax = isPriceAllowed(
        schema,
        next,
        current.priceMax ? Number(current.priceMax) : undefined,
      );
      return {
        ...current,
        transaction: next,
        homeTypes: allowedHomeTypes(schema, next, current.homeTypes),
        priceMin: keepMin ? current.priceMin : "",
        priceMax: keepMax ? current.priceMax : "",
        status: next === "sold" ? "Sold" : "Active",
        event: next === "sold" ? "" : current.event,
      };
    });
  };

  const applySheet = (event?: FormEvent) => {
    event?.preventDefault();
    if (draft.transaction === "sold" && !user) {
      openAuth("login", () => applySheet());
      return;
    }
    const [priceMin, priceMax] = orderedRange(draft.priceMin, draft.priceMax);
    const [sqftMin, sqftMax] = orderedRange(draft.sqftMin, draft.sqftMax);
    const postal = parsePostalList(draft.postal);
    if (postal.invalid.length > 0) {
      setPostalError(
        `Not a valid postal code: ${postal.invalid.join(", ")}. Use L7A or L7A 3K9.`,
      );
      setPanelTab("filters");
      return;
    }

    const term = draft.search.trim();
    let search: string | undefined = term || undefined;
    let postalCodes = postal.codes.length ? postal.codes : undefined;
    if (term && looksLikePostal(term)) {
      const codes = parsePostalList([...(postalCodes ?? []), term].join(",")).codes;
      postalCodes = codes.length ? codes : undefined;
      search = undefined;
    }

    const mls = isMlsTransaction(draft.transaction);
    const homeTypes = allowedHomeTypes(schema, draft.transaction, draft.homeTypes);
    // Only fields visible for this transaction + home types are sent, so
    // nothing stale from another transaction reaches the request.
    const visible = panelVisibleFields(schema, draft.transaction, homeTypes);
    const on = (field: SheetFieldKey) => visible.has(field);
    const [lotSizeMin, lotSizeMax] = orderedRange(draft.lotSizeMin, draft.lotSizeMax);
    const [storiesMin, storiesMax] = orderedRange(draft.floors, draft.floorsMax);
    const [occupancyYearMin, occupancyYearMax] = orderedRange(
      draft.occupancyYearMin,
      draft.occupancyYearMax,
    );
    const [feeMin, feeMax] = orderedRange(draft.feeMin, draft.feeMax);
    const keywords = splitKeywords(draft.keywords);
    const typeIsHomeType = homeTypesFromQuery({ type: query.type }).length > 0;
    const isSold = draft.transaction === "sold";
    setPostalError(null);
    onChange({
      ...query,
      search,
      transaction: draft.transaction,
      // Home types travel as home_type; a non-home-type chip (e.g. Luxury) is
      // kept on MLS searches until the user picks home types.
      type: !mls || typeIsHomeType || homeTypes.length ? undefined : query.type,
      homeTypes: homeTypes.length ? homeTypes : undefined,
      sort: (draft.sort || undefined) as ListingSort | undefined,
      priceMin,
      priceMax,
      city: on("city") ? draft.city.trim() || undefined : undefined,
      neighbourhood: on("neighbourhood") ? draft.neighbourhood.trim() || undefined : undefined,
      postalCodes: on("postal_code") ? postalCodes : undefined,
      bedsMin: num(draft.beds),
      bathsMin: num(draft.baths),
      sqftMin: on("sqft") ? sqftMin : undefined,
      sqftMax: on("sqft") ? sqftMax : undefined,
      lotSizeMin: on("land") ? lotSizeMin : undefined,
      lotSizeMax: on("land") ? lotSizeMax : undefined,
      garagesMin: on("garages") ? num(draft.garages) : undefined,
      storiesMin: on("storeys") ? storiesMin : undefined,
      storiesMax: on("storeys") ? storiesMax : undefined,
      basement: on("basement")
        ? ((draft.basement || undefined) as ListingQuery["basement"] | undefined)
        : undefined,
      yearBuiltMin: on("year_built") ? num(draft.yearBuiltMin) : undefined,
      yearBuiltMax: on("year_built") ? num(draft.yearBuiltMax) : undefined,
      feeMin: on("maintenance") ? feeMin : undefined,
      feeMax: on("maintenance") ? feeMax : undefined,
      ownership: on("ownership") ? draft.ownership || undefined : undefined,
      keywords: on("keywords") && keywords.length ? keywords : undefined,
      status: isSold ? "Sold" : mls ? draft.status || "Active" : undefined,
      openHouse:
        on("open_houses") && !isSold && draft.event === "openHouse" ? true : undefined,
      livestream:
        on("open_houses") && !isSold && draft.event === "livestream" ? true : undefined,
      soldWithinDays: isSold ? query.soldWithinDays : undefined,
      salesStage: on("sales_stage") ? draft.salesStage || undefined : undefined,
      developerName: on("developer_name") ? draft.developerName.trim() || undefined : undefined,
      builderName: on("builder_name") ? draft.builderName.trim() || undefined : undefined,
      preconPropertyId: on("precon_property") ? num(draft.preconProperty) : undefined,
      occupancyYearMin: on("occupancy_year") ? occupancyYearMin : undefined,
      occupancyYearMax: on("occupancy_year") ? occupancyYearMax : undefined,
      hasParking: on("has_parking") && draft.hasParking ? true : undefined,
      hasLocker: on("has_locker") && draft.hasLocker ? true : undefined,
    });
    setSheetOpen(false);
    setPanelTab("filters");
    onOpenChange?.(false);
  };

  const resetDraft = () => setDraft(emptyDraft(draft.transaction));

  const filterFooter =
    panelTab === "ai" ? null : (
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="md"
          className="shrink-0"
          onClick={resetDraft}
          disabled={sameDraft(draft, emptyDraft(draft.transaction))}
        >
          Reset
        </Button>
        <Button variant="primary" size="md" className="flex-1" onClick={() => applySheet()}>
          Show homes
        </Button>
      </div>
    );

  const filterBody = (
    <div id="map-filter-sheet" className="space-y-5">
      <Tabs
        label="Filter panels"
        idBase="map-filters"
        variant="pill"
        value={panelTab}
        onChange={setPanelTab}
        items={[
          { id: "filters", label: "Filters" },
          { id: "ai", label: "AI Search" },
        ]}
      />

      {panelTab === "ai" ? (
        <div
          role="tabpanel"
          id="map-filters-panel-ai"
          aria-labelledby="map-filters-tab-ai"
          className="space-y-3"
        >
          <p className="text-caption text-ink-muted">
            Describe what you want in plain English — we turn it into filters.
          </p>
          <AiSearchBox
            variant="panel"
            basePath="/map-search"
            current={query}
            onSearched={closeSheet}
          />
        </div>
      ) : (
        <form
          role="tabpanel"
          id="map-filters-panel-filters"
          aria-labelledby="map-filters-tab-filters"
          className="space-y-6"
          onSubmit={applySheet}
        >
          <section className="space-y-3">
            <div className="space-y-1.5">
              <span className="block text-small font-medium text-ink">Keyword search</span>
              <SearchInput
                label="Search by address, city, postal code or MLS number"
                value={draft.search}
                onValueChange={(value) => setDraft((d) => ({ ...d, search: value }))}
                placeholder="Address, city, postal or MLS…"
              />
            </div>
          </section>

          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Transaction type" htmlFor="map-transaction">
              <Select
                id="map-transaction"
                value={draft.transaction}
                onChange={(event) =>
                  setDraftTransaction(event.target.value as ListingTransaction)
                }
              >
                {TRANSACTION_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Sort by" htmlFor="map-sheet-sort">
              <Select
                id="map-sheet-sort"
                value={draft.sort}
                onChange={(event) => setDraft((d) => ({ ...d, sort: event.target.value }))}
              >
                {draftSortOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>

            <PanelPriceField
              id="map-sheet-price-min"
              label={`Min ${priceLabelForTransaction(schema, draft.transaction).toLowerCase()}`}
              placeholder="No min"
              value={draft.priceMin}
              options={draftPriceOptions}
              onChange={(next) => setDraft((d) => ({ ...d, priceMin: next }))}
            />

            <PanelPriceField
              id="map-sheet-price-max"
              label={`Max ${priceLabelForTransaction(schema, draft.transaction).toLowerCase()}`}
              placeholder="No max"
              value={draft.priceMax}
              options={draftPriceOptions}
              onChange={(next) => setDraft((d) => ({ ...d, priceMax: next }))}
            />

            <Field label="Bedrooms" htmlFor="map-sheet-beds">
              <Select
                id="map-sheet-beds"
                value={draft.beds}
                onChange={(event) => setDraft((d) => ({ ...d, beds: event.target.value }))}
              >
                <option value="">Any</option>
                {BED_OPTIONS.map((n) => (
                  <option key={n} value={String(n)}>
                    {n}+
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Bathrooms" htmlFor="map-sheet-baths">
              <Select
                id="map-sheet-baths"
                value={draft.baths}
                onChange={(event) => setDraft((d) => ({ ...d, baths: event.target.value }))}
              >
                <option value="">Any</option>
                {BATH_OPTIONS.map((n) => (
                  <option key={n} value={String(n)}>
                    {n}+
                  </option>
                ))}
              </Select>
            </Field>
          </section>

          {isPropertyTypeApplicable(schema, draft.transaction) ? (
            <section className="space-y-3 border-t border-line pt-5">
              <h3 className="text-small font-semibold text-ink">Home type</h3>
              <div className="flex flex-wrap gap-2">
                <ChipToggle
                  active={draft.homeTypes.length === 0}
                  onClick={() => setDraft((d) => ({ ...d, homeTypes: [] }))}
                >
                  All
                </ChipToggle>
                {supportedPropertyTypesFor(schema, draft.transaction).map((homeType) => (
                  <ChipToggle
                    key={homeType}
                    active={draft.homeTypes.includes(homeType)}
                    onClick={() =>
                      setDraft((d) => ({
                        ...d,
                        homeTypes: d.homeTypes.includes(homeType)
                          ? d.homeTypes.filter((value) => value !== homeType)
                          : [...d.homeTypes, homeType],
                      }))
                    }
                  >
                    {HOME_TYPE_LABELS[homeType]}
                  </ChipToggle>
                ))}
              </div>
            </section>
          ) : null}

          <section className="space-y-4 border-t border-line pt-5">
            <div>
              <h3 className="text-small font-semibold text-ink">More details</h3>
              <p className="mt-1 text-caption text-ink-muted">
                {dirty
                  ? "Edit freely, then tap Show homes."
                  : "Only filters that apply to your transaction and home type are shown."}
              </p>
            </div>
            <FilterFields
              draft={draft}
              setDraft={setDraft}
              transaction={draft.transaction}
              schema={schema}
              postalError={postalError}
              clearPostalError={() => setPostalError(null)}
            />
          </section>
        </form>
      )}
    </div>
  );

  return (
    <>
      <SaveSearchButton
        query={query}
        variant="quiet"
        className="h-10 w-10 shrink-0 sm:h-10 sm:w-10 sm:px-0 [&>span]:hidden"
      />
      <Button
        variant="secondary"
        size="md"
        aria-label={sheetFilterCount > 0 ? `Filters, ${sheetFilterCount} active` : "Filters"}
        aria-expanded={sheetOpen}
        aria-controls="map-filter-sheet"
        onClick={openSheet}
        className="relative h-10 shrink-0 gap-1.5 px-2.5 text-ink sm:px-3"
      >
        <FilterIcon />
        <span className="text-caption font-medium">Filters</span>
        {sheetFilterCount > 0 && (
          <span className="inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-navy px-1.5 text-[10px] font-semibold text-white">
            {sheetFilterCount}
          </span>
        )}
      </Button>

      {useDialog ? (
        <Modal
          open={sheetOpen}
          onClose={closeSheet}
          title="Filters"
          description="Adjust your search, then show homes."
          size="lg"
          footer={filterFooter ?? undefined}
        >
          {filterBody}
        </Modal>
      ) : (
        <SideSheet
          open={sheetOpen}
          onClose={closeSheet}
          title="Filters"
          description="Adjust your search, then show homes."
          footer={filterFooter ?? undefined}
        >
          {filterBody}
        </SideSheet>
      )}
    </>
  );
}

function PanelPriceField({
  id,
  label,
  placeholder,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  options: FilterSchema["option_sets"]["price_sale"];
  onChange: (next: string) => void;
}) {
  const inOptions = options.some((option) => String(option.value) === value);
  const selectValue = inOptions ? value : value ? "__custom__" : "";

  return (
    <Field label={label} htmlFor={id}>
      <Select
        id={id}
        value={selectValue}
        onChange={(event) => {
          const next = event.target.value;
          if (next === "__custom__") return;
          onChange(next);
        }}
      >
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option key={option.value} value={String(option.value)}>
            {option.label}
          </option>
        ))}
        {value && !inOptions ? (
          <option value="__custom__">Custom ({formatPrice(Number(value))})</option>
        ) : null}
      </Select>
      <NumericInput
        aria-label={`${label} — type amount`}
        min={0}
        max={100_000_000}
        placeholder="Or type amount"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-2"
      />
    </Field>
  );
}

function FilterFields({
  draft,
  setDraft,
  transaction,
  schema,
  postalError,
  clearPostalError,
}: {
  draft: Draft;
  setDraft: Dispatch<SetStateAction<Draft>>;
  transaction: ListingTransaction;
  schema: FilterSchema;
  postalError: string | null;
  clearPostalError: () => void;
}) {
  const isSold = transaction === "sold";
  const visible = panelVisibleFields(
    schema,
    transaction,
    allowedHomeTypes(schema, transaction, draft.homeTypes),
  );
  const show = (field: SheetFieldKey) => visible.has(field);
  const fields = MAP_FIELDS.filter(
    (field) => show(field) && !(field === "open_houses" && isSold),
  );
  const nonMls = !isMlsTransaction(transaction);
  const floorsMinNum = draft.floors ? Number(draft.floors) : null;
  const floorsMaxNum = draft.floorsMax ? Number(draft.floorsMax) : null;
  const basementOptions = nonMls
    ? [{ value: "", label: "Any" }, ...schema.option_sets.precon_basement]
    : BASEMENT_OPTIONS;
  const ownershipOptions: readonly string[] = nonMls
    ? transaction === "assignment"
      ? schema.option_sets.assignment_ownership_titles
      : schema.option_sets.precon_ownership_titles
    : OWNERSHIP_OPTIONS;
  const occupancyYears = schema.option_sets.occupancy_years.map(String);

  const renderField = (field: SheetFieldKey): ReactNode => {
    switch (field) {
      case "city":
        return (
          <Field label="City" htmlFor="map-sheet-city">
            <Input
              id="map-sheet-city"
              placeholder="e.g. Toronto"
              value={draft.city}
              onChange={(event) => setDraft((d) => ({ ...d, city: event.target.value }))}
            />
          </Field>
        );
      case "postal_code":
        return (
          <Field
            label="Postal code"
            htmlFor="map-sheet-postal"
            hint="L7A or L7A 3K9 — separate several with commas"
            error={postalError}
          >
            <Input
              id="map-sheet-postal"
              placeholder="e.g. L7A, L6P 2K1"
              autoCapitalize="characters"
              autoComplete="postal-code"
              value={draft.postal}
              aria-invalid={postalError ? true : undefined}
              onChange={(event) => {
                clearPostalError();
                setDraft((d) => ({ ...d, postal: event.target.value }));
              }}
            />
          </Field>
        );
      case "sqft":
        return (
          <fieldset>
            <legend className="text-small font-medium text-ink">Size (sq ft)</legend>
            <div className="mt-1.5 grid grid-cols-2 gap-3">
              <NumericInput
                aria-label="Minimum square feet"
                min={0}
                max={100000}
                placeholder="No min"
                value={draft.sqftMin}
                onChange={(event) => setDraft((d) => ({ ...d, sqftMin: event.target.value }))}
              />
              <NumericInput
                aria-label="Maximum square feet"
                min={0}
                max={100000}
                placeholder="No max"
                value={draft.sqftMax}
                onChange={(event) => setDraft((d) => ({ ...d, sqftMax: event.target.value }))}
              />
            </div>
          </fieldset>
        );
      case "garages":
        return (
          <ChipField
            label="Garages"
            value={draft.garages}
            options={GARAGE_OPTIONS}
            suffix="+"
            onChange={(garages) => setDraft((d) => ({ ...d, garages }))}
          />
        );
      case "storeys":
        return (
          <fieldset>
            <legend className="text-small font-medium text-ink">Floors</legend>
            <div className="mt-1.5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <ChipField
                label="Min"
                value={draft.floors}
                options={FLOOR_OPTIONS}
                isDisabled={(option) => floorsMaxNum !== null && option > floorsMaxNum}
                onChange={(floors) =>
                  setDraft((d) => {
                    const nextMin = floors ? Number(floors) : null;
                    const currentMax = d.floorsMax ? Number(d.floorsMax) : null;
                    if (nextMin !== null && currentMax !== null && nextMin > currentMax) {
                      return { ...d, floors, floorsMax: floors };
                    }
                    return { ...d, floors };
                  })
                }
              />
              <ChipField
                label="Max"
                value={draft.floorsMax}
                options={FLOOR_OPTIONS}
                isDisabled={(option) => floorsMinNum !== null && option < floorsMinNum}
                onChange={(floorsMax) =>
                  setDraft((d) => {
                    const nextMax = floorsMax ? Number(floorsMax) : null;
                    const currentMin = d.floors ? Number(d.floors) : null;
                    if (nextMax !== null && currentMin !== null && nextMax < currentMin) {
                      return { ...d, floors: floorsMax, floorsMax };
                    }
                    return { ...d, floorsMax };
                  })
                }
              />
            </div>
          </fieldset>
        );
      case "land":
        return (
          <fieldset>
            <legend className="text-small font-medium text-ink">Lot size (sq ft)</legend>
            <div className="mt-1.5 grid grid-cols-2 gap-3">
              <NumericInput
                aria-label="Minimum lot size"
                min={0}
                max={10_000_000}
                placeholder="No min"
                value={draft.lotSizeMin}
                onChange={(event) => setDraft((d) => ({ ...d, lotSizeMin: event.target.value }))}
              />
              <NumericInput
                aria-label="Maximum lot size"
                min={0}
                max={10_000_000}
                placeholder="No max"
                value={draft.lotSizeMax}
                onChange={(event) => setDraft((d) => ({ ...d, lotSizeMax: event.target.value }))}
              />
            </div>
          </fieldset>
        );
      case "neighbourhood":
        return (
          <Field label="Neighbourhood" htmlFor="map-sheet-neighbourhood">
            <Input
              id="map-sheet-neighbourhood"
              placeholder="e.g. Liberty Village"
              value={draft.neighbourhood}
              onChange={(event) => setDraft((d) => ({ ...d, neighbourhood: event.target.value }))}
            />
          </Field>
        );
      case "builder_name":
        return (
          <Field label="Builder" htmlFor="map-builder">
            <Input
              id="map-builder"
              placeholder="Builder name"
              value={draft.builderName}
              onChange={(event) => setDraft((d) => ({ ...d, builderName: event.target.value }))}
            />
          </Field>
        );
      case "occupancy_year":
        return (
          <fieldset>
            <legend className="text-small font-medium text-ink">Occupancy year</legend>
            <div className="mt-1.5 grid grid-cols-2 gap-3">
              <Select
                aria-label="Earliest occupancy year"
                value={draft.occupancyYearMin}
                onChange={(event) =>
                  setDraft((d) => ({ ...d, occupancyYearMin: event.target.value }))
                }
              >
                <option value="">No min</option>
                {withCurrent(occupancyYears, draft.occupancyYearMin).map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </Select>
              <Select
                aria-label="Latest occupancy year"
                value={draft.occupancyYearMax}
                onChange={(event) =>
                  setDraft((d) => ({ ...d, occupancyYearMax: event.target.value }))
                }
              >
                <option value="">No max</option>
                {withCurrent(occupancyYears, draft.occupancyYearMax).map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </Select>
            </div>
          </fieldset>
        );
      case "has_parking":
      case "has_locker":
        return (
          <div className="space-y-1.5">
            <span className="block text-small font-medium text-ink">Includes</span>
            <div className="flex flex-wrap gap-2">
              {show("has_parking") ? (
                <ChipToggle
                  active={draft.hasParking === "1"}
                  onClick={() => setDraft((d) => ({ ...d, hasParking: d.hasParking ? "" : "1" }))}
                >
                  Parking
                </ChipToggle>
              ) : null}
              {show("has_locker") ? (
                <ChipToggle
                  active={draft.hasLocker === "1"}
                  onClick={() => setDraft((d) => ({ ...d, hasLocker: d.hasLocker ? "" : "1" }))}
                >
                  Locker
                </ChipToggle>
              ) : null}
            </div>
          </div>
        );
      case "maintenance":
        return (
          <fieldset>
            <legend className="text-small font-medium text-ink">
              {transaction === "rent" ? "Rent extras / fees (monthly)" : "Maintenance fees (monthly)"}
            </legend>
            <div className="mt-1.5 grid grid-cols-2 gap-3">
              <NumericInput
                aria-label="Minimum monthly maintenance fee"
                min={0}
                max={100000}
                placeholder="No min"
                value={draft.feeMin}
                onChange={(event) => setDraft((d) => ({ ...d, feeMin: event.target.value }))}
              />
              <NumericInput
                aria-label="Maximum monthly maintenance fee"
                min={0}
                max={100000}
                placeholder="No max"
                value={draft.feeMax}
                onChange={(event) => setDraft((d) => ({ ...d, feeMax: event.target.value }))}
              />
            </div>
          </fieldset>
        );
      case "ownership":
        return (
          <Field label="Ownership / title" htmlFor="map-ownership">
            <Select
              id="map-ownership"
              value={draft.ownership}
              onChange={(event) => setDraft((d) => ({ ...d, ownership: event.target.value }))}
            >
              <option value="">Any</option>
              {withCurrent(ownershipOptions, draft.ownership).map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </Select>
          </Field>
        );
      case "keywords":
        return (
          <Field
            label="Keywords"
            htmlFor="map-keywords"
            hint="Matches the description, address, features and appliances — listings with any selected keyword."
          >
            <KeywordPicker
              id="map-keywords"
              value={draft.keywords}
              onChange={(next) => setDraft((d) => ({ ...d, keywords: next }))}
            />
          </Field>
        );
      case "basement":
        return (
          <div className="space-y-1.5">
            <span className="block text-small font-medium text-ink">Basement</span>
            <div className="flex flex-wrap gap-2">
              {basementOptions.map((option) => (
                <ChipToggle
                  key={option.value || "any"}
                  active={draft.basement === option.value}
                  onClick={() => setDraft((d) => ({ ...d, basement: option.value }))}
                >
                  {option.label}
                </ChipToggle>
              ))}
            </div>
          </div>
        );
      case "year_built":
        return <MapYearBuiltFields draft={draft} setDraft={setDraft} />;
      case "sales_stage":
        return (
          <Field label="Sales stage" htmlFor="map-sales-stage">
            <Select
              id="map-sales-stage"
              value={draft.salesStage}
              onChange={(event) => setDraft((d) => ({ ...d, salesStage: event.target.value }))}
            >
              <option value="">Any</option>
              {SALES_STAGE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
        );
      case "developer_name":
        return (
          <Field label="Developer" htmlFor="map-developer">
            <Input
              id="map-developer"
              placeholder="Builder or developer name"
              value={draft.developerName}
              onChange={(event) => setDraft((d) => ({ ...d, developerName: event.target.value }))}
            />
          </Field>
        );
      case "precon_property":
        return (
          <Field label="Project ID" htmlFor="map-precon-property">
            <NumericInput
              id="map-precon-property"
              min={1}
              max={9_999_999}
              placeholder="Linked precon project id"
              value={draft.preconProperty}
              onChange={(event) => setDraft((d) => ({ ...d, preconProperty: event.target.value }))}
            />
          </Field>
        );
      case "open_houses":
        return (
          <Field label="Events" htmlFor="map-sheet-events">
            <Select
              id="map-sheet-events"
              value={draft.event}
              onChange={(event) => setDraft((d) => ({ ...d, event: event.target.value }))}
            >
              {EVENT_OPTIONS.map((option) => (
                <option key={option.value || "any"} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
        );
      default:
        return null;
    }
  };

  const summaryValues: FilterSummaryValues = {
    city: draft.city,
    postal: draft.postal,
    sqftMin: draft.sqftMin,
    sqftMax: draft.sqftMax,
    garages: draft.garages,
    floorsMin: draft.floors,
    floorsMax: draft.floorsMax,
    lotSizeMin: draft.lotSizeMin,
    lotSizeMax: draft.lotSizeMax,
    basementLabel: draft.basement
      ? basementOptions.find((option) => option.value === draft.basement)?.label
      : undefined,
    yearBuiltMin: draft.yearBuiltMin,
    yearBuiltMax: draft.yearBuiltMax,
    salesStage: draft.salesStage,
    developerName: draft.developerName,
    preconProperty: draft.preconProperty,
    neighbourhood: draft.neighbourhood,
    builderName: draft.builderName,
    occupancyYearMin: draft.occupancyYearMin,
    occupancyYearMax: draft.occupancyYearMax,
    hasParking: draft.hasParking === "1",
    hasLocker: draft.hasLocker === "1",
    keywords: draft.keywords,
    feeMin: draft.feeMin,
    feeMax: draft.feeMax,
    ownership: draft.ownership,
    event: draft.event,
  };

  return (
    <FilterGroups
      fields={fields}
      transaction={transaction}
      renderField={renderField}
      summarize={(field) => summarizeFilterField(field, summaryValues)}
      idPrefix="map-sheet-group"
    />
  );
}

/** Detail fields the map panel offers — the same set as the listings sheet. */
const MAP_FIELDS: readonly SheetFieldKey[] = [
  "city",
  "neighbourhood",
  "postal_code",
  "sqft",
  "land",
  "garages",
  "storeys",
  "basement",
  "year_built",
  "ownership",
  "maintenance",
  "has_parking",
  "has_locker",
  "sales_stage",
  "occupancy_year",
  "developer_name",
  "builder_name",
  "precon_property",
  "open_houses",
  "keywords",
];

/** Keep a URL value selectable even when it is not in the option list. */
function withCurrent(options: readonly string[], current: string): string[] {
  if (!current) return [...options];
  const lower = current.toLowerCase();
  return options.some((option) => option.toLowerCase() === lower)
    ? [...options]
    : [current, ...options];
}

function MapYearBuiltFields({
  draft,
  setDraft,
}: {
  draft: Draft;
  setDraft: Dispatch<SetStateAction<Draft>>;
}) {
  const min = draft.yearBuiltMin ? Number(draft.yearBuiltMin) : null;
  const max = draft.yearBuiltMax ? Number(draft.yearBuiltMax) : null;
  const age = matchPropertyAgePreset(min, max);
  const ageValue = age?.id ?? "";
  const yearMaxDisplay = age ? "" : draft.yearBuiltMax;

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-start">
      <Field label="Property age" htmlFor="map-property-age">
        <Select
          id="map-property-age"
          value={ageValue}
          onChange={(event) => {
            const years = propertyAgeToYears(event.target.value as PropertyAgeId | "");
            setDraft((d) => ({
              ...d,
              yearBuiltMin: years.min != null ? String(years.min) : "",
              yearBuiltMax: years.max != null ? String(years.max) : "",
            }));
          }}
        >
          <option value="">Any</option>
          {PROPERTY_AGE_OPTIONS.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </Select>
      </Field>

      <Field
        label="Built in or before"
        htmlFor="map-year-max"
        hint={
          age
            ? "Clear property age to set a specific year."
            : "Few listings publish a year built."
        }
      >
        <NumericInput
          id="map-year-max"
          min={1800}
          max={2100}
          placeholder="Any year"
          value={yearMaxDisplay}
          disabled={Boolean(age)}
          onChange={(event) =>
            setDraft((d) => ({
              ...d,
              yearBuiltMin: "",
              yearBuiltMax: event.target.value,
            }))
          }
        />
      </Field>
    </div>
  );
}

function ChipField({
  label,
  value,
  options,
  suffix = "",
  isDisabled,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly number[];
  suffix?: string;
  isDisabled?: (option: number) => boolean;
  onChange: (next: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <span className="block text-small font-medium text-ink">{label}</span>
      <div className="flex flex-wrap gap-2">
        <ChipToggle active={!value} onClick={() => onChange("")}>
          Any
        </ChipToggle>
        {options.map((option) => {
          const disabled = isDisabled?.(option) ?? false;
          return (
            <ChipToggle
              key={option}
              active={value === String(option)}
              aria-disabled={disabled || undefined}
              onClick={() => {
                if (disabled) return;
                onChange(value === String(option) ? "" : String(option));
              }}
              className={
                disabled
                  ? "cursor-not-allowed opacity-50 hover:border-line hover:text-ink-muted"
                  : undefined
              }
            >
              {option}
              {suffix}
            </ChipToggle>
          );
        })}
      </div>
    </div>
  );
}

function FilterIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 6h16M7 12h10M10 18h4"
        stroke="currentColor"
        strokeWidth="2.25"
        strokeLinecap="round"
      />
    </svg>
  );
}
