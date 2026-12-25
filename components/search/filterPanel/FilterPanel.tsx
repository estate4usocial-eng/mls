"use client";

import {
  useState,
  type Dispatch,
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
import { AreaCityFields } from "@/components/search/filterPanel/AreaCityFields";
import { areaByKey, citiesLabel, splitCities } from "@/lib/constants/areas";
import { FilterGroups } from "@/components/search/FilterGroups";
import { KeywordPicker } from "@/components/search/KeywordPicker";
import { MultiChipField, splitCsv } from "@/components/search/MultiChipField";
import { YearBuiltFields } from "@/components/search/YearBuiltFields";
import { Modal } from "@/components/ui/Modal";
import { SideSheet } from "@/components/ui/SideSheet";
import { Tabs } from "@/components/ui/Tabs";
import { getTransactionFacets, type ListingFacets } from "@/lib/api/properties";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";
import { useMediaQuery } from "@/lib/hooks/useMediaQuery";
import { useListingFacets } from "@/lib/queries/properties";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";
import {
  EVENT_OPTIONS,
  summarizeFilterField,
  type FilterSummaryValues,
} from "@/lib/search/filterGroups";
import {
  DEFAULT_FILTER_SCHEMA,
  SALES_STAGE_OPTIONS,
  transactionOptionsFor,
  isMlsTransaction,
  isPriceAllowed,
  isPropertyTypeApplicable,
  hasPriceFilter,
  priceLabelForTransaction,
  priceOptionsForTransaction,
  supportedPropertyTypesFor,
  panelVisibleFields as visibleSheetFields,
  type FilterSchema,
  type SheetFieldKey,
} from "@/lib/search/filterSchema";
import {
  BASEMENT_OPTIONS,
  BUILDING_OPTIONS,
  FLOOR_OPTIONS,
  GARAGE_OPTIONS,
  OWNERSHIP_OPTIONS,
} from "@/lib/search/listingFilterOptions";
import {
  STOREY_OPTIONS,
  UNIT_FLOOR_OPTIONS,
  mlsFieldScopeNote,
  LOT_ACRE_OPTIONS,
  MLS_HOME_TYPES,
  MLS_NON_HOME_TYPES,
  UNIT_OPTIONS,
} from "@/lib/search/mlsFilters";
import {
  LISTING_SORTS,
  RELEVANCE_SORT,
  type HomeTypeKey,
  type ListingQuery,
  type ListingTransaction,
  type TransactionFacets,
} from "@/lib/types/domain";
import { cn } from "@/lib/utils/cn";
import { formatNumber, formatPrice } from "@/lib/utils/format";
import { parsePostalList } from "@/lib/utils/postal";
import {
  HOME_TYPE_TO_UI,
  clearHiddenDraftFields,
  draftFromParams,
  draftToParamChanges,
  emptyDraft,
  sameDraft,
  stageListingParams,
  type Draft,
} from "@/lib/search/panelDraft";

type PanelTab = "filters" | "ai";

/**
 * The Filters panel (dialog on md+, side sheet on phones) for the listings
 * page and map search. It edits a draft of the current search and calls
 * `onApply` with the new URL params on Show homes; nothing changes before.
 *
 * Rules (also enforced by the backend):
 * - Fields follow the transaction and the picked home types; a field that
 *   stops applying is cleared, so hidden filters never narrow results.
 * - MLS options show how many homes each would give (facets v2).
 */
export function FilterPanel({
  open,
  onClose,
  params,
  onApply,
  schema = DEFAULT_FILTER_SCHEMA,
  idBase,
  showSearch = false,
  aiBasePath,
  aiCurrent,
}: {
  open: boolean;
  onClose: () => void;
  /** The applied search (URL params) the draft starts from. */
  params: URLSearchParams;
  /** Show homes: the new params (page reset, canonical form) and the applied draft. */
  onApply: (next: URLSearchParams, draft: Draft) => void;
  schema?: FilterSchema;
  /** Prefix for element ids ("listing", "map"). */
  idBase: string;
  /** Show a keyword search box in the panel (map search has no search bar). */
  showSearch?: boolean;
  aiBasePath?: "/listings" | "/map-search";
  aiCurrent: ListingQuery;
}) {
  const { user, openAuth } = useAuth();
  const [panelTab, setPanelTab] = useState<PanelTab>("filters");
  const [draft, setDraft] = useState<Draft>(() => draftFromParams(params));
  const [postalError, setPostalError] = useState<string | null>(null);

  // Start from the applied search each time the panel opens, and follow the
  // URL while it is closed.
  const paramKey = params.toString();
  const [synced, setSynced] = useState({ open, paramKey });
  if (synced.open !== open || (!open && synced.paramKey !== paramKey)) {
    setSynced({ open, paramKey });
    if (open || synced.paramKey !== paramKey) {
      setDraft(draftFromParams(params));
      setPanelTab("filters");
      setPostalError(null);
    }
  }

  const draftFacets = useTransactionFacets(draft.transaction);
  const mls = isMlsTransaction(draft.transaction);

  const useDialog = useMediaQuery("(min-width: 768px)");
  const dirty = !sameDraft(draft, draftFromParams(params));
  const blank = {
    ...emptyDraft(draft.transaction),
    search: showSearch ? "" : draft.search,
  };


  const apply = () => {
    if (draft.transaction === "sold" && !user) {
      openAuth("login", apply);
      return;
    }
    const postal = parsePostalList(draft.postal);
    if (postal.invalid.length > 0) {
      setPostalError(
        `Not a valid postal code: ${postal.invalid.join(", ")}. Use L7A or L7A 3K9.`,
      );
      setPanelTab("filters");
      return;
    }
    setPostalError(null);
    const changes = draftToParamChanges(
      draft,
      postal.codes,
      schema,
      mls ? null : draftFacets?.availableFields,
      showSearch,
    );
    onApply(stageListingParams(params, changes), draft);
  };

  const id = (suffix: string) => `${idBase}-${suffix}`;

  const footer =
    panelTab === "ai" ? undefined : (
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="md"
          className="shrink-0"
          onClick={() => setDraft(blank)}
          disabled={sameDraft(draft, blank)}
        >
          Reset
        </Button>
        <Button variant="primary" size="md" className="flex-1" onClick={apply}>
          Show homes
        </Button>
      </div>
    );

  const body = (
    <div id={id("filter-sheet")} className="space-y-5">
      <Tabs
        label="Filter panels"
        idBase={id("filters")}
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
          id={id("filters-panel-ai")}
          aria-labelledby={id("filters-tab-ai")}
          className="space-y-3"
        >
          <p className="text-small text-ink-muted">
            Describe what you want in plain English — we turn it into filters.
          </p>
          <AiSearchBox
            variant="panel"
            basePath={aiBasePath}
            current={aiCurrent}
            onSearched={onClose}
          />
        </div>
      ) : (
        <form
          role="tabpanel"
          id={id("filters-panel-filters")}
          aria-labelledby={id("filters-tab-filters")}
          className="space-y-6"
          onSubmit={(event) => {
            event.preventDefault();
            apply();
          }}
        >
          <ListingFilterForm
            draft={draft}
            setDraft={setDraft}
            params={params}
            schema={schema}
            idBase={idBase}
            showSearch={showSearch}
            active={open}
            dirty={dirty}
            postalError={postalError}
            setPostalError={setPostalError}
          />
          {/* Enter in a text field applies, like Show homes. */}
          <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
        </form>
      )}
    </div>
  );

  return useDialog ? (
    <Modal
      open={open}
      onClose={onClose}
      title="Filters"
      description="Adjust your search, then show homes."
      size="lg"
      footer={footer}
    >
      {body}
    </Modal>
  ) : (
    <SideSheet
      open={open}
      onClose={onClose}
      title="Filters"
      description="Adjust your search, then show homes."
      footer={footer}
    >
      {body}
    </SideSheet>
  );
}


/**
 * The listings filter form: Basics, Home type and More details, with live
 * counts and only the filters that apply to the transaction, home types and
 * data. The listings page panel and Studio's keyword pages both use it, so
 * the two always offer exactly the same filters.
 */
export function ListingFilterForm({
  draft,
  setDraft,
  params,
  schema,
  idBase,
  showSearch,
  active,
  dirty,
  postalError,
  setPostalError,
}: {
  draft: Draft;
  setDraft: Dispatch<SetStateAction<Draft>>;
  /** The applied search the live counts start from. */
  params: URLSearchParams;
  schema: FilterSchema;
  /** Prefix for element ids. */
  idBase: string;
  /** Show the keyword search box. */
  showSearch: boolean;
  /** Fetch live counts for the draft (the panel is open). */
  active: boolean;
  /** The draft differs from the applied search. */
  dirty: boolean;
  postalError: string | null;
  setPostalError: (message: string | null) => void;
}) {
  const { user, openAuth } = useAuth();
  const paramKey = params.toString();
  const open = active;
  const draftFacets = useTransactionFacets(draft.transaction);
  const nonMlsTabTotals = useNonMlsTabTotals();
  const mls = isMlsTransaction(draft.transaction);
  // Counts for what Show homes would return, refreshed as the draft changes.
  // Always request MLS facets (rewriting precon/assignment → sale) so the
  // transaction dropdown can show For sale / Rent / Sold counts too.
  const draftSearch = useDebouncedValue(
    open
      ? mlsFacetsSearchKey(
          mls
            ? stageListingParams(
                params,
                draftToParamChanges(
                  draft,
                  parsePostalList(draft.postal).codes,
                  schema,
                  null,
                  showSearch,
                ),
              ).toString()
            : paramKey,
        )
      : mlsFacetsSearchKey(paramKey),
    300,
  );
  const draftMlsFacets = useListingFacets(draftSearch, open).data ?? null;

  const setDraftTransaction = (next: ListingTransaction) => {
    if (next === "sold" && !user) {
      openAuth("login", () => {
        setDraft((current) =>
          clearHiddenDraftFields(
            {
              ...current,
              transaction: "sold",
              status: "Sold",
              event: "",
              listedSince: "",
            },
            schema,
            "sold",
          ),
        );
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
      return clearHiddenDraftFields(
        {
          ...current,
          transaction: next,
          priceMin: keepMin ? current.priceMin : "",
          priceMax: keepMax ? current.priceMax : "",
          // "All" has no price sorts (sale prices and rents don't compare).
          sort: !hasPriceFilter(next) && current.sort.startsWith("price") ? "newest" : current.sort,
          status: next === "sold" ? "Sold" : "Active",
          event:
            next === "sold" || !isMlsTransaction(next) ? "" : current.event,
          soldWithinDays: next === "sold" ? current.soldWithinDays : "",
          soldFrom: next === "sold" ? current.soldFrom : "",
          soldTo: next === "sold" ? current.soldTo : "",
          listedSince: next === "sold" ? "" : current.listedSince,
        },
        schema,
        next,
      );
    });
  };

  /** A home type change drops the filters that stop applying (unit floor without Condo, ...). */
  const setDraftHomeTypes = (homeTypes: string[]) => {
    setDraft((current) =>
      clearHiddenDraftFields(
        { ...current, homeTypes },
        schema,
        current.transaction,
        isMlsTransaction(current.transaction)
          ? null
          : draftFacets?.availableFields,
      ),
    );
  };

  const supportedHomeTypes: HomeTypeKey[] = mls
    ? [...MLS_HOME_TYPES]
    : supportedPropertyTypesFor(schema, draft.transaction);
  const homeTypeChip = (homeType: HomeTypeKey) => {
    const count = mls
      ? draftMlsFacets?.homeTypes[homeType]
      : draftFacets?.propertyTypes[homeType];
    const active = draft.homeTypes.includes(homeType);
    return (
      <ChipToggle
        key={homeType}
        active={active}
        onClick={() =>
          setDraftHomeTypes(
            active
              ? draft.homeTypes.filter((value) => value !== homeType)
              : [...draft.homeTypes, homeType],
          )
        }
      >
        {HOME_TYPE_TO_UI[homeType] ?? homeType}
        {typeof count === "number" ? (
          <span
            className={cn(
              "ml-1 text-caption font-normal",
              active ? "text-white/80" : "text-ink-muted",
            )}
          >
            ({formatNumber(count)})
          </span>
        ) : null}
      </ChipToggle>
    );
  };
  const propertyTypeApplicable =
    mls || isPropertyTypeApplicable(schema, draft.transaction);
  const priceOptions = priceOptionsForTransaction(schema, draft.transaction);
  const priceLabel = priceLabelForTransaction(
    schema,
    draft.transaction,
  ).toLowerCase();
  const hasSemantic = Boolean(params.get("semantic") || params.get("ai"));
  const transactionSorts = hasPriceFilter(draft.transaction)
    ? LISTING_SORTS
    : LISTING_SORTS.filter((option) => !option.value.startsWith("price"));
  const sortOptions =
    hasSemantic || draft.sort === RELEVANCE_SORT.value
      ? [RELEVANCE_SORT, ...transactionSorts]
      : transactionSorts;
  const id = (suffix: string) => `${idBase}-${suffix}`;

  return (
    <>
      {showSearch ? (
        <section className="space-y-3">
          <h3 className="text-h3 text-ink">Keyword search</h3>
          <SearchInput
            label="Search by address, city, postal code or MLS number"
            value={draft.search}
            onValueChange={(value) =>
              setDraft((d) => ({ ...d, search: value }))
            }
            placeholder="Address, city, postal or MLS…"
          />
        </section>
      ) : null}

      <section className="space-y-3">
        <h3 className="text-h3 text-ink">Basics</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Transaction type" htmlFor={id("sheet-transaction")}>
            <Select
              id={id("sheet-transaction")}
              value={draft.transaction}
              onChange={(event) =>
                setDraftTransaction(event.target.value as ListingTransaction)
              }
            >
            {transactionOptionsFor(draft.transaction).map((option) => (
              <option key={option.value} value={option.value}>
                {withTabCount(
                  option.label,
                  option.value,
                  draftMlsFacets,
                  nonMlsTabTotals,
                )}
              </option>
            ))}
            </Select>
          </Field>

          <Field label="Sort by" htmlFor={id("sheet-sort")}>
            <Select
              id={id("sheet-sort")}
              value={draft.sort}
              onChange={(event) =>
                setDraft((d) => ({ ...d, sort: event.target.value }))
              }
            >
              {sortOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>

          {/* Signed out, sold prices are hidden, so there is no sold price filter. */}
          {hasPriceFilter(draft.transaction) && !(draft.transaction === "sold" && !user) ? (
            <>
              <PanelPriceField
                id={id("sheet-price-min")}
                label={`Min ${priceLabel}`}
                placeholder="No min"
                value={draft.priceMin}
                options={priceOptions}
                onChange={(next) => setDraft((d) => ({ ...d, priceMin: next }))}
              />
              <PanelPriceField
                id={id("sheet-price-max")}
                label={`Max ${priceLabel}`}
                placeholder="No max"
                value={draft.priceMax}
                options={priceOptions}
                onChange={(next) => setDraft((d) => ({ ...d, priceMax: next }))}
              />
            </>
          ) : (
            <p className="text-caption text-ink-muted sm:col-span-2">
              Choose For sale or For rent to filter by price.
            </p>
          )}

          <CountSelect
            id={id("sheet-beds")}
            label="Bedrooms"
            hint={mls ? "Above grade: the 3 in 3+1" : undefined}
            value={draft.beds}
            options={schema.option_sets.bedrooms}
            counts={mls ? (draftMlsFacets?.options.beds ?? null) : null}
            onChange={(beds) => setDraft((d) => ({ ...d, beds }))}
          />
          {mls ? (
            <CountSelect
              id={id("sheet-beds-plus")}
              label="Bedrooms+"
              hint="Below grade or den: the 1 in 3+1"
              value={draft.bedsPlus}
              options={BEDS_PLUS_OPTIONS}
              counts={draftMlsFacets?.options.beds_plus ?? null}
              onChange={(bedsPlus) => setDraft((d) => ({ ...d, bedsPlus }))}
            />
          ) : null}
          <CountSelect
            id={id("sheet-baths")}
            label="Bathrooms"
            value={draft.baths}
            options={schema.option_sets.bathrooms}
            counts={mls ? (draftMlsFacets?.options.baths ?? null) : null}
            onChange={(baths) => setDraft((d) => ({ ...d, baths }))}
          />
        </div>
      </section>

      {propertyTypeApplicable ? (
        <section className="space-y-3 border-t border-line pt-5">
          <div>
            <h3 className="text-h3 text-ink">Home type</h3>
            <p className="mt-1 text-small text-ink-muted">
              Narrow results to the kinds of homes you want.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <ChipToggle
              active={draft.homeTypes.length === 0}
              onClick={() => setDraftHomeTypes([])}
            >
              {mls ? "All homes" : "All"}
            </ChipToggle>
            {supportedHomeTypes.map(homeTypeChip)}
          </div>
          {mls ? (
            <div className="flex flex-wrap items-center gap-2 border-t border-dashed border-line pt-3">
              <span className="text-small text-ink-muted">Not homes:</span>
              {MLS_NON_HOME_TYPES.map(homeTypeChip)}
            </div>
          ) : null}
          {mls && draft.homeTypes.length === 0 ? (
            <p className="text-small text-ink-muted">
              Pick a home type for more filters: unit floor for condos, storeys for
              houses, units for multiplexes, lot size for land. Shops, offices and
              businesses show only when you pick Commercial.
            </p>
          ) : null}
        </section>
      ) : null}

      <section className="space-y-4 border-t border-line pt-5">
        <div>
          <h3 className="text-h3 text-ink">
            More details
          </h3>
          <p className="mt-1 text-small text-ink-muted">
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
          facets={draftFacets}
          mlsFacets={draftMlsFacets}
          postalError={postalError}
          clearPostalError={() => setPostalError(null)}
        />
      </section>
    </>
  );
}

/** "3+" select whose options show how many homes each gives (MLS). */
const BEDS_PLUS_OPTIONS = [1, 2, 3] as const;

function CountSelect({
  id,
  label,
  hint,
  value,
  options,
  counts,
  onChange,
}: {
  id: string;
  label: string;
  hint?: string;
  value: string;
  options: readonly number[];
  counts: { value: string; count: number }[] | null;
  onChange: (next: string) => void;
}) {
  return (
    <Field label={label} htmlFor={id} hint={hint}>
      <Select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">Any</option>
        {options.map((n) => {
          const count = counts?.find((item) => item.value === String(n))?.count;
          return (
            <option
              key={n}
              value={String(n)}
              disabled={count === 0 && value !== String(n)}
            >
              {n}+{typeof count === "number" ? ` (${formatNumber(count)})` : ""}
            </option>
          );
        })}
      </Select>
    </Field>
  );
}

/** Preset select + typed amount — safe inside overflow scroll (no popup menu). */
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
          <option value="__custom__">
            Custom ({formatPrice(Number(value))})
          </option>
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
  facets,
  mlsFacets,
  postalError,
  clearPostalError,
}: {
  draft: Draft;
  setDraft: Dispatch<SetStateAction<Draft>>;
  transaction: ListingTransaction;
  schema: FilterSchema;
  facets: TransactionFacets | null;
  /** MLS option counts + fields with data for the draft (facets?v=2). */
  mlsFacets: ListingFacets | null;
  postalError: string | null;
  clearPostalError: () => void;
}) {
  // MLS: schema show/hide (unchanged). Precon / assignment: v4
  // common_filters + intersection of property_type_filters, gated on facet
  // available_fields.
  const visible = visibleSheetFields(
    schema,
    transaction,
    draft.homeTypes,
    isMlsTransaction(transaction)
      ? mlsFacets?.visibleFields
      : facets?.availableFields,
  );
  // "condos only" next to a filter when other picked types are not narrowed.
  const scope = (field: SheetFieldKey) => {
    const note = isMlsTransaction(transaction)
      ? mlsFieldScopeNote(field, draft.homeTypes)
      : null;
    return note ? (
      <span className="ml-1.5 font-normal text-ink-muted">· {note}</span>
    ) : null;
  };
  const optionCounts = (field: string) => mlsFacets?.options[field] ?? null;
  const show = (field: SheetFieldKey) => visible.has(field);
  const isSold = transaction === "sold";
  const nonMls = !isMlsTransaction(transaction);
  const floorsMinNum = draft.floors ? Number(draft.floors) : null;
  const floorsMaxNum = draft.floorsMax ? Number(draft.floorsMax) : null;
  const ranges = nonMls ? facets?.ranges : undefined;
  const storiesMax = ranges?.stories?.max;
  const floorOptions =
    typeof storiesMax === "number"
      ? FLOOR_OPTIONS.filter((option) => option <= Math.max(1, storiesMax))
      : FLOOR_OPTIONS;
  const basementOptions: ReadonlyArray<{ value: string; label: string }> = nonMls
    ? schema.option_sets.precon_basement
    : BASEMENT_OPTIONS;
  const ownershipOptions: string[] = nonMls
    ? facets?.ownershipTypes.length
      ? facets.ownershipTypes.map((bucket) => bucket.value)
      : transaction === "assignment"
        ? schema.option_sets.assignment_ownership_titles
        : schema.option_sets.precon_ownership_titles
    : [...OWNERSHIP_OPTIONS];
  const salesStageOptions = facets?.salesStages.length
    ? facets.salesStages.map((bucket) => ({
        value: bucket.value,
        label: `${
          SALES_STAGE_OPTIONS.find(
            (option) =>
              option.value.toLowerCase() === bucket.value.toLowerCase(),
          )?.label ?? bucket.value
        } (${formatNumber(bucket.count)})`,
      }))
    : [...SALES_STAGE_OPTIONS];
  const occupancyYears: string[] = facets?.occupancyYears.length
    ? facets.occupancyYears
        .map((bucket) => bucket.value)
        .sort((a, b) => Number(a) - Number(b))
    : schema.option_sets.occupancy_years.map(String);

  const renderField = (field: SheetFieldKey): ReactNode => {
    switch (field) {
      case "city":
        return (
          <AreaCityFields
            area={draft.area}
            city={draft.city}
            transaction={draft.transaction}
            cityFacets={nonMls ? facets?.cities : null}
            onChange={({ area, city }) => setDraft((d) => ({ ...d, area, city }))}
          />
        );

      case "neighbourhood":
        return facets?.neighbourhoods.length ? (
          <FacetSelect
            id="sheet-neighbourhood"
            label="Neighbourhood"
            value={draft.neighbourhood}
            buckets={facets.neighbourhoods}
            onChange={(neighbourhood) =>
              setDraft((d) => ({ ...d, neighbourhood }))
            }
          />
        ) : (
          <Field label="Neighbourhood" htmlFor="sheet-neighbourhood">
            <Input
              id="sheet-neighbourhood"
              placeholder="e.g. Liberty Village"
              value={draft.neighbourhood}
              onChange={(event) =>
                setDraft((d) => ({ ...d, neighbourhood: event.target.value }))
              }
            />
          </Field>
        );

      case "postal_code":
        return (
          <Field
            label="Postal code"
            htmlFor="sheet-postal"
            hint="L7A or L7A 3K9 — separate several with commas"
            error={postalError}
          >
            <Input
              id="sheet-postal"
              placeholder="e.g. L7A, L6P 2K1"
              autoCapitalize="characters"
              autoComplete="postal-code"
              value={draft.postal}
              aria-invalid={postalError ? true : undefined}
              aria-describedby={
                postalError ? "sheet-postal-error" : "sheet-postal-hint"
              }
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
            <legend className="text-small font-medium text-ink">
              Size (sq ft)
            </legend>
            <div className="mt-1.5 grid grid-cols-2 gap-3">
              <NumericInput
                aria-label="Minimum square feet"
                min={0}
                max={100000}
                placeholder={rangePlaceholder("No min", ranges?.area?.min)}
                value={draft.sqftMin}
                onChange={(event) =>
                  setDraft((d) => ({ ...d, sqftMin: event.target.value }))
                }
              />
              <NumericInput
                aria-label="Maximum square feet"
                min={0}
                max={100000}
                placeholder={rangePlaceholder("No max", ranges?.area?.max)}
                value={draft.sqftMax}
                onChange={(event) =>
                  setDraft((d) => ({ ...d, sqftMax: event.target.value }))
                }
              />
            </div>
          </fieldset>
        );

      case "land":
        return (
          <fieldset>
            <legend className="text-small font-medium text-ink">
              {/* Projects state lots as frontage ("36' lots"); the backend
                  matches precon lot filters against frontage in feet. */}
              {transaction === "precon" ? "Lot frontage (ft)" : "Lot size (sq ft)"}
            </legend>
            <div className="mt-1.5 grid grid-cols-2 gap-3">
              <NumericInput
                aria-label={transaction === "precon" ? "Minimum lot frontage" : "Minimum lot size"}
                min={0}
                max={10_000_000}
                placeholder={rangePlaceholder("No min", ranges?.lotSize?.min)}
                value={draft.lotSizeMin}
                onChange={(event) =>
                  setDraft((d) => ({ ...d, lotSizeMin: event.target.value }))
                }
              />
              <NumericInput
                aria-label={transaction === "precon" ? "Maximum lot frontage" : "Maximum lot size"}
                min={0}
                max={10_000_000}
                placeholder={rangePlaceholder("No max", ranges?.lotSize?.max)}
                value={draft.lotSizeMax}
                onChange={(event) =>
                  setDraft((d) => ({ ...d, lotSizeMax: event.target.value }))
                }
              />
            </div>
          </fieldset>
        );

      case "garages":
        return (
          <ChipField
            label={<>Garages{scope("garages")}</>}
            value={draft.garages}
            options={GARAGE_OPTIONS}
            suffix="+"
            onChange={(garages) => setDraft((d) => ({ ...d, garages }))}
          />
        );

      case "unit_floor":
        return (
          <MultiChipField
            label={<>Unit floor{scope("unit_floor")}</>}
            options={UNIT_FLOOR_OPTIONS}
            value={draft.unitFloors}
            counts={optionCounts("unit_floor")}
            onChange={(unitFloors) => setDraft((d) => ({ ...d, unitFloors }))}
          />
        );

      case "units":
        return (
          <MultiChipField
            label={<>Units{scope("units")}</>}
            options={UNIT_OPTIONS}
            value={draft.units}
            counts={optionCounts("units")}
            onChange={(units) => setDraft((d) => ({ ...d, units }))}
          />
        );

      case "lot_acres":
        return (
          <MultiChipField
            label={<>Lot size{scope("lot_acres")}</>}
            options={LOT_ACRE_OPTIONS}
            value={draft.lotAcres}
            counts={optionCounts("lot_acres")}
            onChange={(lotAcres) => setDraft((d) => ({ ...d, lotAcres }))}
          />
        );

      case "storeys":
        if (!nonMls) {
          return (
            <MultiChipField
              label={<>Storeys{scope("storeys")}</>}
              options={STOREY_OPTIONS}
              value={draft.storeys}
              counts={optionCounts("storeys")}
              onChange={(storeys) =>
                setDraft((d) => ({ ...d, storeys, floors: "", floorsMax: "" }))
              }
            />
          );
        }
        return (
          <fieldset>
            <legend className="text-small font-medium text-ink">Storeys</legend>
            <div className="mt-1.5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <ChipField
                label="Min"
                value={draft.floors}
                options={floorOptions}
                isDisabled={(option) =>
                  floorsMaxNum !== null && option > floorsMaxNum
                }
                onChange={(floors) =>
                  setDraft((d) => {
                    const nextMin = floors ? Number(floors) : null;
                    const currentMax = d.floorsMax ? Number(d.floorsMax) : null;
                    if (
                      nextMin !== null &&
                      currentMax !== null &&
                      nextMin > currentMax
                    ) {
                      return { ...d, floors, floorsMax: floors };
                    }
                    return { ...d, floors };
                  })
                }
              />
              <ChipField
                label="Max"
                value={draft.floorsMax}
                options={floorOptions}
                isDisabled={(option) =>
                  floorsMinNum !== null && option < floorsMinNum
                }
                onChange={(floorsMax) =>
                  setDraft((d) => {
                    const nextMax = floorsMax ? Number(floorsMax) : null;
                    const currentMin = d.floors ? Number(d.floors) : null;
                    if (
                      nextMax !== null &&
                      currentMin !== null &&
                      nextMax < currentMin
                    ) {
                      return { ...d, floors: floorsMax, floorsMax };
                    }
                    return { ...d, floorsMax };
                  })
                }
              />
            </div>
          </fieldset>
        );

      case "basement":
        return (
          <MultiChipField
            label={<>Basement{scope("basement")}</>}
            options={basementOptions}
            value={draft.basement}
            counts={optionCounts("basement")}
            onChange={(basement) => setDraft((d) => ({ ...d, basement }))}
          />
        );

      case "year_built":
        return (
          <YearBuiltFields
            yearBuiltMin={draft.yearBuiltMin}
            yearBuiltMax={draft.yearBuiltMax}
            onChange={(years) => setDraft((d) => ({ ...d, ...years }))}
          />
        );

      case "building_type":
        return (
          <Field label="Building type" htmlFor="sheet-building">
            <Select
              id="sheet-building"
              value={draft.building}
              onChange={(event) =>
                setDraft((d) => ({ ...d, building: event.target.value }))
              }
            >
              <option value="">Any</option>
              {BUILDING_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </Select>
          </Field>
        );

      case "ownership":
        return (
          <Field label="Ownership / title" htmlFor="sheet-ownership">
            <Select
              id="sheet-ownership"
              value={draft.ownership}
              onChange={(event) =>
                setDraft((d) => ({ ...d, ownership: event.target.value }))
              }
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

      case "maintenance":
        return (
          <fieldset>
            <legend className="text-small font-medium text-ink">
              {transaction === "rent"
                ? "Rent extras / fees (monthly)"
                : "Maintenance fees (monthly)"}
              {scope("maintenance")}
            </legend>
            <div className="mt-1.5 grid grid-cols-2 gap-3">
              <NumericInput
                aria-label="Minimum monthly maintenance fee"
                min={0}
                max={100000}
                placeholder={rangePlaceholder(
                  "No min",
                  ranges?.maintenanceFee?.min,
                )}
                value={draft.feeMin}
                onChange={(event) =>
                  setDraft((d) => ({ ...d, feeMin: event.target.value }))
                }
              />
              <NumericInput
                aria-label="Maximum monthly maintenance fee"
                min={0}
                max={100000}
                placeholder={rangePlaceholder(
                  "No max",
                  ranges?.maintenanceFee?.max,
                )}
                value={draft.feeMax}
                onChange={(event) =>
                  setDraft((d) => ({ ...d, feeMax: event.target.value }))
                }
              />
            </div>
          </fieldset>
        );

      case "has_parking":
      case "has_locker":
        // Parking + locker render together as one "Includes" chip row.
        return (
          <div className="space-y-1.5">
            <span className="block text-small font-medium text-ink">
              Includes{scope("has_parking")}
            </span>
            <div className="flex flex-wrap gap-2">
              {show("has_parking") ? (
                <ChipToggle
                  active={draft.hasParking === "1"}
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      hasParking: d.hasParking ? "" : "1",
                    }))
                  }
                >
                  Parking
                </ChipToggle>
              ) : null}
              {show("has_locker") ? (
                <ChipToggle
                  active={draft.hasLocker === "1"}
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      hasLocker: d.hasLocker ? "" : "1",
                    }))
                  }
                >
                  Locker
                </ChipToggle>
              ) : null}
            </div>
          </div>
        );

      case "sales_stage":
        return (
          <Field label="Sales stage" htmlFor="sheet-sales-stage">
            <Select
              id="sheet-sales-stage"
              value={draft.salesStage}
              onChange={(event) =>
                setDraft((d) => ({ ...d, salesStage: event.target.value }))
              }
            >
              <option value="">Any</option>
              {draft.salesStage &&
              !salesStageOptions.some(
                (option) => option.value === draft.salesStage,
              ) ? (
                <option value={draft.salesStage}>{draft.salesStage}</option>
              ) : null}
              {salesStageOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
        );

      case "developer_name":
        return facets?.developers.length ? (
          <FacetSelect
            id="sheet-developer"
            label="Developer"
            value={draft.developerName}
            buckets={facets.developers}
            onChange={(developerName) =>
              setDraft((d) => ({ ...d, developerName }))
            }
          />
        ) : (
          <Field label="Developer" htmlFor="sheet-developer">
            <Input
              id="sheet-developer"
              placeholder="Builder or developer name"
              value={draft.developerName}
              onChange={(event) =>
                setDraft((d) => ({ ...d, developerName: event.target.value }))
              }
            />
          </Field>
        );

      case "builder_name":
        return facets?.builders.length ? (
          <FacetSelect
            id="sheet-builder"
            label="Builder"
            value={draft.builderName}
            buckets={facets.builders}
            onChange={(builderName) => setDraft((d) => ({ ...d, builderName }))}
          />
        ) : (
          <Field label="Builder" htmlFor="sheet-builder">
            <Input
              id="sheet-builder"
              placeholder="Builder name"
              value={draft.builderName}
              onChange={(event) =>
                setDraft((d) => ({ ...d, builderName: event.target.value }))
              }
            />
          </Field>
        );

      case "precon_property":
        return (
          <Field label="Project ID" htmlFor="sheet-precon-property">
            <NumericInput
              id="sheet-precon-property"
              min={1}
              max={9_999_999}
              placeholder="Linked precon project id"
              value={draft.preconProperty}
              onChange={(event) =>
                setDraft((d) => ({ ...d, preconProperty: event.target.value }))
              }
            />
          </Field>
        );

      case "occupancy_year":
        return (
          <fieldset>
            <legend className="text-small font-medium text-ink">
              Occupancy year
            </legend>
            <div className="mt-1.5 grid grid-cols-2 gap-3">
              <Select
                aria-label="Earliest occupancy year"
                value={draft.occupancyYearMin}
                onChange={(event) =>
                  setDraft((d) => ({
                    ...d,
                    occupancyYearMin: event.target.value,
                  }))
                }
              >
                <option value="">No min</option>
                {withCurrent(occupancyYears, draft.occupancyYearMin).map(
                  (year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ),
                )}
              </Select>
              <Select
                aria-label="Latest occupancy year"
                value={draft.occupancyYearMax}
                onChange={(event) =>
                  setDraft((d) => ({
                    ...d,
                    occupancyYearMax: event.target.value,
                  }))
                }
              >
                <option value="">No max</option>
                {withCurrent(occupancyYears, draft.occupancyYearMax).map(
                  (year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ),
                )}
              </Select>
            </div>
          </fieldset>
        );

      case "listed_since":
        return (
          <Field label="Listed since" htmlFor="sheet-listed-since">
            <Input
              id="sheet-listed-since"
              type="date"
              value={draft.listedSince}
              onChange={(event) =>
                setDraft((d) => ({ ...d, listedSince: event.target.value }))
              }
            />
          </Field>
        );

      case "sold_within_days":
        return (
          <Field label="Sold in last" htmlFor="sheet-sold-within">
            <Select
              id="sheet-sold-within"
              value={draft.soldWithinDays}
              onChange={(event) =>
                setDraft((d) => ({ ...d, soldWithinDays: event.target.value }))
              }
            >
              <option value="">Any time</option>
              {schema.option_sets.sold_within_days.map((days) => (
                <option key={days} value={String(days)}>
                  {days} days
                </option>
              ))}
            </Select>
          </Field>
        );

      case "sold_date": {
        // A reversed range would match nothing; flag it instead of sending it.
        const reversed = Boolean(draft.soldFrom && draft.soldTo && draft.soldFrom > draft.soldTo);
        return (
          <fieldset className="min-w-0">
            <legend className="mb-1.5 text-small font-medium leading-snug text-ink">Sold date</legend>
            <div className="grid grid-cols-2 gap-3">
              <Field label="From" htmlFor="sheet-sold-from">
                <Input
                  id="sheet-sold-from"
                  type="date"
                  value={draft.soldFrom}
                  max={draft.soldTo || undefined}
                  onChange={(event) => setDraft((d) => ({ ...d, soldFrom: event.target.value }))}
                />
              </Field>
              <Field label="To" htmlFor="sheet-sold-to" error={reversed ? "Pick a date after From." : null}>
                <Input
                  id="sheet-sold-to"
                  type="date"
                  value={draft.soldTo}
                  min={draft.soldFrom || undefined}
                  aria-invalid={reversed || undefined}
                  onChange={(event) => setDraft((d) => ({ ...d, soldTo: event.target.value }))}
                />
              </Field>
            </div>
          </fieldset>
        );
      }

      case "open_houses":
        return (
          <Field label="Events" htmlFor="sheet-events">
            <Select
              id="sheet-events"
              value={draft.event}
              onChange={(event) =>
                setDraft((d) => ({ ...d, event: event.target.value }))
              }
            >
              {EVENT_OPTIONS.map((option) => (
                <option key={option.value || "any"} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
        );

      case "keywords":
        return (
          <Field
            label="Keywords"
            htmlFor="sheet-keywords"
            hint="Matches the description, address, features and appliances — listings with any selected keyword. Pick presets and/or type your own."
          >
            <KeywordPicker
              id="sheet-keywords"
              value={draft.keywords}
              onChange={(next) => setDraft((d) => ({ ...d, keywords: next }))}
            />
          </Field>
        );

      default:
        return null;
    }
  };

  const basementLabel =
    draft.basement
      .split(",")
      .filter(Boolean)
      .map((kind) => basementOptions.find((option) => option.value === kind)?.label ?? kind)
      .join(", ") || undefined;
  const summaryValues: FilterSummaryValues = {
    city: citiesLabel(splitCities(draft.city)) || areaByKey(draft.area)?.label,
    neighbourhood: draft.neighbourhood,
    postal: draft.postal,
    sqftMin: draft.sqftMin,
    sqftMax: draft.sqftMax,
    lotSizeMin: draft.lotSizeMin,
    lotSizeMax: draft.lotSizeMax,
    lotFrontage: transaction === "precon",
    garages: draft.garages,
    floorsMin: draft.floors,
    floorsMax: draft.floorsMax,
    storeys: splitCsv(draft.storeys),
    unitFloors: splitCsv(draft.unitFloors),
    units: splitCsv(draft.units),
    lotAcres: splitCsv(draft.lotAcres),
    basementLabel,
    yearBuiltMin: draft.yearBuiltMin,
    yearBuiltMax: draft.yearBuiltMax,
    building: draft.building,
    ownership: draft.ownership,
    feeMin: draft.feeMin,
    feeMax: draft.feeMax,
    hasParking: draft.hasParking === "1",
    hasLocker: draft.hasLocker === "1",
    salesStage: draft.salesStage,
    developerName: draft.developerName,
    builderName: draft.builderName,
    preconProperty: draft.preconProperty,
    occupancyYearMin: draft.occupancyYearMin,
    occupancyYearMax: draft.occupancyYearMax,
    listedSince: draft.listedSince,
    soldWithinDays: draft.soldWithinDays,
    soldFrom: draft.soldFrom,
    soldTo: draft.soldTo,
    event: draft.event,
    keywords: draft.keywords,
  };

  return (
    <FilterGroups
      fields={Array.from(visible).filter(
        (field) => !(field === "open_houses" && isSold),
      )}
      transaction={transaction}
      renderField={renderField}
      summarize={(field) => summarizeFilterField(field, summaryValues)}
      idPrefix="sheet-group"
    />
  );
}

/** Facets for precon / assignment (null for MLS or on failure). */
export function useTransactionFacets(
  transaction: ListingTransaction,
): TransactionFacets | null {
  const nonMls = !isMlsTransaction(transaction);
  const { data } = useMlsQuery<TransactionFacets | null>(
    ["listings", "facets", transaction],
    () => (nonMls ? getTransactionFacets(transaction) : Promise.resolve(null)),
    null,
  );
  return nonMls ? (data ?? null) : null;
}

/**
 * Always-on Preconstruction + Assignments totals for the transaction
 * dropdown, matching For sale / Rent / Sold tab counts.
 */
export function useNonMlsTabTotals(): NonMlsTabTotals {
  const precon = useMlsQuery<TransactionFacets | null>(
    ["listings", "facets", "precon"],
    () => getTransactionFacets("precon"),
    null,
  );
  const assignment = useMlsQuery<TransactionFacets | null>(
    ["listings", "facets", "assignment"],
    () => getTransactionFacets("assignment"),
    null,
  );
  return {
    precon: precon.data?.total ?? null,
    assignment: assignment.data?.total ?? null,
  };
}

/**
 * Facets v2 needs an MLS transaction. When the URL is precon/assignment,
 * rewrite to sale so sale/rent/sold tab counts still load for the dropdown.
 */
export function mlsFacetsSearchKey(search: string | URLSearchParams): string {
  const params = new URLSearchParams(
    typeof search === "string" ? search : search.toString(),
  );
  const raw = (
    params.get("transaction_type") ||
    params.get("tx") ||
    ""
  ).toLowerCase();
  if (raw === "precon" || raw === "assignment") {
    params.set("transaction_type", "sale");
    params.delete("tx");
  }
  return params.toString();
}

function rangePlaceholder(
  base: string,
  bound: number | null | undefined,
): string {
  return typeof bound === "number" ? `${base} (${formatNumber(bound)})` : base;
}

/** Keep a URL value selectable even when it is not in the option list. */
function withCurrent(options: readonly string[], current: string): string[] {
  if (!current) return [...options];
  const lower = current.toLowerCase();
  return options.some((option) => option.toLowerCase() === lower)
    ? [...options]
    : [current, ...options];
}

/** Select fed by facet buckets (value + count). */
function FacetSelect({
  id,
  label,
  value,
  buckets,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  buckets: readonly { value: string; count: number }[];
  onChange: (next: string) => void;
}) {
  const match = buckets.find(
    (bucket) => bucket.value.toLowerCase() === value.toLowerCase(),
  );
  const selected = match?.value ?? value;
  return (
    <Field label={label} htmlFor={id}>
      <Select
        id={id}
        value={selected}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">Any</option>
        {value && !match ? <option value={value}>{value}</option> : null}
        {buckets.map((bucket) => (
          <option key={bucket.value} value={bucket.value}>
            {bucket.value} ({formatNumber(bucket.count)})
          </option>
        ))}
      </Select>
    </Field>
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
  label: ReactNode;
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
        {options.map((option) => (
          <ChipToggle
            key={option}
            disabled={isDisabled?.(option)}
            className={cn(
              isDisabled?.(option)
                ? "cursor-not-allowed opacity-50 hover:border-line hover:text-ink-muted"
                : "",
            )}
            active={value === String(option)}
            onClick={() => {
              if (isDisabled?.(option)) return;
              onChange(value === String(option) ? "" : String(option));
            }}
          >
            {option}
            {suffix}
          </ChipToggle>
        ))}
      </div>
    </div>
  );
}

/** Totals for Preconstruction / Assignments (inventory-wide facets). */
export type NonMlsTabTotals = Partial<
  Record<"precon" | "assignment", number | null | undefined>
>;

/**
 * "For sale (66,012)" from MLS facets tabs, and the same for Preconstruction /
 * Assignments from their inventory totals.
 */
export function withTabCount(
  label: string,
  transaction: ListingTransaction,
  facets: ListingFacets | null,
  nonMlsTotals?: NonMlsTabTotals | null,
): string {
  if (transaction === "precon" || transaction === "assignment") {
    const count = nonMlsTotals?.[transaction];
    return typeof count === "number"
      ? `${label} (${formatNumber(count)})`
      : label;
  }
  if (!facets) return label;
  // "All" = for sale + for rent + sold (null, so left out, when sold is locked
  // for this viewer) + preconstruction + assignments.
  const count =
    transaction === "all"
      ? facets.tabs.sale +
        facets.tabs.rent +
        (facets.tabs.sold ?? 0) +
        (nonMlsTotals?.precon ?? 0) +
        (nonMlsTotals?.assignment ?? 0)
      : facets.tabs[transaction];
  return typeof count === "number"
    ? `${label} (${formatNumber(count)})`
    : label;
}
