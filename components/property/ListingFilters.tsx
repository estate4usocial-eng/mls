"use client";

import {
  useEffect,
  useState,
  type Dispatch,
  type FormEvent,
  type ReactNode,
  type SetStateAction,
} from "react";
import { createPortal } from "react-dom";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/Button";
import {
  Field,
  Input,
  NumericInput,
  Select,
  ChipToggle,
} from "@/components/ui/Field";
import { usePendingNavigation, usePendingSearchParams } from "@/components/navigation/PendingNavigation";
import { AiSearchBox } from "@/components/search/AiSearchBox";
import {
  FilterChipMenu,
  FilterChipOption,
  FilterMenuPanel,
} from "@/components/search/FilterChipMenu";
import { PriceRangeChip } from "@/components/search/PriceRangeChip";
import { SaveSearchButton } from "@/components/search/SaveSearchButton";
import { Modal } from "@/components/ui/Modal";
import { SideSheet } from "@/components/ui/SideSheet";
import { Tabs } from "@/components/ui/Tabs";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";
import { useMediaQuery } from "@/lib/hooks/useMediaQuery";
import { cn } from "@/lib/utils/cn";
import {
  BASEMENT_OPTIONS,
  BUILDING_OPTIONS,
  FLOOR_OPTIONS,
  GARAGE_OPTIONS,
  KEYWORD_OPTIONS,
  OWNERSHIP_OPTIONS,
  PROPERTY_AGE_OPTIONS,
  matchKeywordOption,
  matchPropertyAgePreset,
  propertyAgeToYears,
  type PropertyAgeId,
} from "@/lib/search/listingFilterOptions";
import {
  DEFAULT_FILTER_SCHEMA,
  SALES_STAGE_OPTIONS,
  TRANSACTION_OPTIONS,
  ALL_SHEET_FIELDS,
  NON_MLS_ONLY_FIELDS,
  allowedHomeTypes,
  hiddenSheetFieldsForTransaction,
  isMlsTransaction,
  isPriceAllowed,
  isPropertyTypeApplicable,
  priceLabelForTransaction,
  priceOptionsForTransaction,
  supportedPropertyTypesFor,
  visibleFieldsFor,
  type FilterSchema,
  type SheetFieldKey,
} from "@/lib/search/filterSchema";
import { getTransactionFacets } from "@/lib/api/properties";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";
import {
  LISTING_SORTS,
  RELEVANCE_SORT,
  type HomeTypeKey,
  type ListingTransaction,
  type TransactionFacets,
} from "@/lib/types/domain";
import { formatNumber, formatPrice } from "@/lib/utils/format";
import { formatPostal, looksLikePostal, parsePostalList } from "@/lib/utils/postal";
import { matchKnownCity } from "@/lib/constants/cities";
import { rememberLastSearch } from "@/lib/personalize/lastSearch";
import { rememberPlace } from "@/lib/personalize/places";
import {
  buildListingQueryString,
  parseListingSearch,
} from "@/lib/utils/searchParams";
import { STATUS_TABS } from "@/lib/utils/status";

/** Promote legacy URL keys to the MLS contract names, then drop the aliases. */
function canonicalizeListingParams(params: URLSearchParams): URLSearchParams {
  const query = parseListingSearch(params);
  const page = params.get("page");
  const next = new URLSearchParams(buildListingQueryString({
    ...query,
    page: page && Number(page) > 1 ? Number(page) : undefined,
  }));
  return next;
}

/** Draft field → canonical URL key (MLS filter contract). Bar owns price/beds/baths. */
const PANEL_FIELDS = [
  { draft: "city", url: "city" },
  { draft: "neighbourhood", url: "neighbourhood" },
  { draft: "postal", url: "postal_code" },
  { draft: "sqftMin", url: "sqft_min" },
  { draft: "sqftMax", url: "sqft_max" },
  { draft: "lotSizeMin", url: "lot_size_min" },
  { draft: "lotSizeMax", url: "lot_size_max" },
  { draft: "garages", url: "garages_min" },
  { draft: "floors", url: "stories_min" },
  { draft: "basement", url: "basement" },
  { draft: "yearBuiltMin", url: "year_built_min" },
  { draft: "yearBuiltMax", url: "year_built_max" },
  { draft: "floorsMax", url: "stories_max" },
  { draft: "feeMin", url: "maintenance_fee_min" },
  { draft: "feeMax", url: "maintenance_fee_max" },
  { draft: "listedSince", url: "listed_since" },
  { draft: "building", url: "structure_type" },
  { draft: "ownership", url: "common_interest" },
  { draft: "keywords", url: "keywords" },
  { draft: "soldWithinDays", url: "sold_within_days" },
  { draft: "salesStage", url: "sales_stage" },
  { draft: "developerName", url: "developer_name" },
  { draft: "builderName", url: "builder_name" },
  { draft: "occupancyYearMin", url: "occupancy_year_min" },
  { draft: "occupancyYearMax", url: "occupancy_year_max" },
  { draft: "hasParking", url: "has_parking" },
  { draft: "hasLocker", url: "has_locker" },
  { draft: "preconProperty", url: "precon_property" },
  { draft: "event", url: "has_open_house" },
] as const;

/** Events filter — open house / livestream (sale & rent only). */
const EVENT_OPTIONS = [
  { value: "", label: "Any" },
  { value: "openHouse", label: "Open houses only" },
  { value: "livestream", label: "Livestreams only" },
] as const;

type PanelKey = (typeof PANEL_FIELDS)[number]["draft"];
type DetailDraft = Record<PanelKey, string>;

/** Full panel draft — quick filters + details; applied only on Show homes. */
type Draft = DetailDraft & {
  transaction: ListingTransaction;
  priceMin: string;
  priceMax: string;
  beds: string;
  baths: string;
  homeTypes: string[];
  sort: string;
  status: string;
};

type PanelTab = "filters" | "ai";

/** Canonical (+ a few display-only) keys that count toward the Filters badge. */
const ALL_KEYS = [
  "semantic",
  "search",
  "type",
  "home_type",
  "poly",
  "transaction_type",
  "price_min",
  "price_max",
  "bedrooms",
  "bathrooms",
  "beds_min",
  "baths_min",
  "status",
  "has_livestream",
  ...PANEL_FIELDS.map((field) => field.url),
] as const;
type FilterKey = (typeof ALL_KEYS)[number];

const EMPTY_DETAILS: DetailDraft = {
  city: "",
  neighbourhood: "",
  postal: "",
  sqftMin: "",
  sqftMax: "",
  lotSizeMin: "",
  lotSizeMax: "",
  garages: "",
  floors: "",
  basement: "",
  yearBuiltMin: "",
  yearBuiltMax: "",
  floorsMax: "",
  feeMin: "",
  feeMax: "",
  listedSince: "",
  building: "",
  ownership: "",
  keywords: "",
  soldWithinDays: "",
  salesStage: "",
  developerName: "",
  builderName: "",
  occupancyYearMin: "",
  occupancyYearMax: "",
  hasParking: "",
  hasLocker: "",
  preconProperty: "",
  event: "",
};

/** Map sheet visibility keys → draft fields cleared when a field is not visible. */
const SHEET_FIELD_DRAFT_KEYS: Partial<Record<SheetFieldKey, Array<keyof DetailDraft>>> = {
  city: ["city"],
  neighbourhood: ["neighbourhood"],
  postal_code: ["postal"],
  sqft: ["sqftMin", "sqftMax"],
  land: ["lotSizeMin", "lotSizeMax"],
  basement: ["basement"],
  garages: ["garages"],
  storeys: ["floors", "floorsMax"],
  year_built: ["yearBuiltMin", "yearBuiltMax"],
  maintenance: ["feeMin", "feeMax"],
  listed_since: ["listedSince"],
  building_type: ["building"],
  ownership: ["ownership"],
  keywords: ["keywords"],
  sold_within_days: ["soldWithinDays"],
  open_houses: ["event"],
  sales_stage: ["salesStage"],
  developer_name: ["developerName"],
  builder_name: ["builderName"],
  occupancy_year: ["occupancyYearMin", "occupancyYearMax"],
  has_parking: ["hasParking"],
  has_locker: ["hasLocker"],
  precon_property: ["preconProperty"],
  property_type: [],
  tax: [],
};

function emptyDraft(transaction: ListingTransaction = "sale"): Draft {
  return {
    ...EMPTY_DETAILS,
    transaction,
    priceMin: "",
    priceMax: "",
    beds: "",
    baths: "",
    homeTypes: [],
    sort: "newest",
    status: transaction === "sold" ? "Sold" : "Active",
  };
}

function paramGet(params: URLSearchParams, ...keys: string[]): string {
  for (const key of keys) {
    const value = params.get(key);
    if (value) return value;
  }
  return "";
}

function postalDraft(raw: string | null): string {
  return parsePostalList(raw ?? "").codes.map(formatPostal).join(", ");
}

const UI_TO_HOME_TYPE: Record<string, string> = {
  Detached: "detached",
  "Semi-Detached": "semi",
  Townhome: "townhouse",
  Condo: "condo",
};

const HOME_TYPE_TO_UI: Record<string, string> = {
  detached: "Detached",
  semi: "Semi-Detached",
  townhouse: "Townhome",
  condo: "Condo",
};

function resolveHomeTypesFromParams(params: URLSearchParams): string[] {
  if (params.get("type") === "Rental") return [];
  const fromHomeType = params
    .getAll("home_type")
    .flatMap((value) => value.split(","))
    .map((value) => value.trim().toLowerCase())
    .filter((value) => value === "detached" || value === "semi" || value === "townhouse" || value === "condo");
  if (fromHomeType.length > 0) return Array.from(new Set(fromHomeType));
  const legacyType = paramGet(params, "type");
  if (!legacyType) return [];
  const mapped = UI_TO_HOME_TYPE[legacyType];
  return mapped ? [mapped] : [];
}

function draftFromParams(params: URLSearchParams): Draft {
  const livestream = paramGet(params, "has_livestream", "livestream");
  const openHouse = paramGet(params, "has_open_house", "openHouse");
  const transaction = parseTransactionParam(params);
  const hasSemantic = Boolean(paramGet(params, "semantic", "ai"));
  const event =
    livestream === "1" || livestream === "true"
      ? "livestream"
      : openHouse === "1" || openHouse === "true"
        ? "openHouse"
        : "";
  return {
    city: paramGet(params, "city"),
    neighbourhood: paramGet(params, "neighbourhood"),
    postal: postalDraft(paramGet(params, "postal_code", "postal")),
    sqftMin: paramGet(params, "sqft_min", "sqftMin", "building_area_min"),
    sqftMax: paramGet(params, "sqft_max", "sqftMax", "building_area_max"),
    lotSizeMin: paramGet(params, "lot_size_min"),
    lotSizeMax: paramGet(params, "lot_size_max"),
    garages: paramGet(params, "garages_min", "garages"),
    floors: paramGet(params, "stories_min", "floors"),
    basement: paramGet(params, "basement"),
    yearBuiltMin: paramGet(params, "year_built_min", "yearBuiltMin"),
    yearBuiltMax: paramGet(params, "year_built_max", "yearBuiltMax"),
    floorsMax: paramGet(params, "stories_max", "floorsMax"),
    feeMin: paramGet(params, "maintenance_fee_min", "association_fee_min", "feeMin"),
    feeMax: paramGet(params, "maintenance_fee_max", "association_fee_max", "feeMax"),
    listedSince: paramGet(params, "listed_since", "listedSince"),
    building: paramGet(params, "structure_type", "building"),
    ownership: paramGet(params, "common_interest", "ownership"),
    keywords: paramGet(params, "keywords"),
    soldWithinDays: paramGet(params, "sold_within_days", "soldWithinDays"),
    salesStage: paramGet(params, "sales_stage", "salesStage"),
    developerName: paramGet(params, "developer_name", "developerName"),
    builderName: paramGet(params, "builder_name"),
    occupancyYearMin: paramGet(params, "occupancy_year_min"),
    occupancyYearMax: paramGet(params, "occupancy_year_max"),
    hasParking:
      paramGet(params, "has_parking") === "1" || paramGet(params, "has_parking") === "true"
        ? "1"
        : "",
    hasLocker:
      paramGet(params, "has_locker") === "1" || paramGet(params, "has_locker") === "true"
        ? "1"
        : "",
    preconProperty: paramGet(params, "precon_property", "preconProperty"),
    event,
    transaction,
    priceMin: paramGet(params, "price_min", "priceMin"),
    priceMax: paramGet(params, "price_max", "priceMax"),
    beds: paramGet(params, "bedrooms", "beds_min", "beds"),
    baths: paramGet(params, "bathrooms", "baths_min", "baths"),
    homeTypes: resolveHomeTypesFromParams(params),
    sort: params.get("sort") ?? (hasSemantic ? RELEVANCE_SORT.value : "newest"),
    status:
      transaction === "sold"
        ? "Sold"
        : paramGet(params, "status") || "Active",
  };
}

function parseTransactionParam(params: URLSearchParams): ListingTransaction {
  const raw = paramGet(params, "transaction_type", "tx").toLowerCase();
  if (raw === "rent" || params.get("type") === "Rental") return "rent";
  if (raw === "sold") return "sold";
  if (raw === "precon") return "precon";
  if (raw === "assignment") return "assignment";
  return "sale";
}

/** Sheet field → URL keys it owns (used to strip stale params). */
const SHEET_FIELD_URL_KEYS: Partial<Record<SheetFieldKey, string[]>> = {
  city: ["city"],
  neighbourhood: ["neighbourhood"],
  postal_code: ["postal_code"],
  sqft: ["sqft_min", "sqft_max"],
  land: ["lot_size_min", "lot_size_max"],
  basement: ["basement"],
  garages: ["garages_min"],
  storeys: ["stories_min", "stories_max"],
  year_built: ["year_built_min", "year_built_max"],
  maintenance: ["maintenance_fee_min", "maintenance_fee_max"],
  listed_since: ["listed_since"],
  building_type: ["structure_type"],
  ownership: ["common_interest"],
  open_houses: ["has_open_house", "has_livestream"],
  sold_within_days: ["sold_within_days"],
  sales_stage: ["sales_stage", "exclude_stage"],
  developer_name: ["developer_name"],
  builder_name: ["builder_name"],
  occupancy_year: ["occupancy_year_min", "occupancy_year_max"],
  has_parking: ["has_parking"],
  has_locker: ["has_locker"],
  precon_property: ["precon_property"],
  keywords: ["keywords"],
};

/** URL keys that only precon / assignment understand — never kept on MLS. */
const NON_MLS_URL_KEYS = [
  "neighbourhood",
  "builder_name",
  "occupancy_year_min",
  "occupancy_year_max",
  "has_parking",
  "has_locker",
  "exclude_stage",
  "lot_size_min",
  "lot_size_max",
] as const;

/**
 * Fields the panel shows for a transaction. MLS: today's show/hide rules.
 * Precon / assignment: common_filters ∪ ⋂ property_type_filters[homeTypes],
 * gated on facet `available_fields` when loaded.
 */
function visibleSheetFields(
  schema: FilterSchema,
  transaction: ListingTransaction,
  homeTypes: readonly string[],
  availableFields?: readonly string[] | null,
): Set<SheetFieldKey> {
  const visible = visibleFieldsFor(schema, transaction, homeTypes, availableFields);
  if (isMlsTransaction(transaction)) {
    for (const field of NON_MLS_ONLY_FIELDS) visible.delete(field);
    // MLS has never had a lot-size control; keep its UI and requests unchanged.
    visible.delete("land");
  }
  return visible;
}

function clearHiddenDraftFields(
  draft: Draft,
  schema: FilterSchema,
  transaction: ListingTransaction,
  availableFields?: readonly string[] | null,
): Draft {
  const next = { ...draft };
  if (isMlsTransaction(transaction)) {
    // Unchanged MLS behaviour: clear the schema's hidden list.
    for (const field of hiddenSheetFieldsForTransaction(schema, transaction)) {
      const keys = SHEET_FIELD_DRAFT_KEYS[field];
      if (!keys) continue;
      for (const key of keys) next[key] = "";
    }
    for (const field of NON_MLS_ONLY_FIELDS) {
      for (const key of SHEET_FIELD_DRAFT_KEYS[field] ?? []) next[key] = "";
    }
    next.lotSizeMin = "";
    next.lotSizeMax = "";
    return next;
  }

  next.homeTypes = allowedHomeTypes(schema, transaction, next.homeTypes);
  const visible = visibleSheetFields(schema, transaction, next.homeTypes, availableFields);
  for (const field of ALL_SHEET_FIELDS) {
    if (field === "property_type" || visible.has(field)) continue;
    for (const key of SHEET_FIELD_DRAFT_KEYS[field] ?? []) next[key] = "";
  }
  next.event = "";
  next.soldWithinDays = "";
  next.listedSince = "";
  next.building = "";
  next.status = "Active";
  return next;
}

/**
 * URL keys to clear for `transaction`. MLS keeps the schema `hide` list (plus
 * non-MLS-only keys). Precon / assignment clear every field outside the
 * visible set for the given home types, so nothing stale reaches the request.
 */
function hiddenUrlClears(
  schema: FilterSchema,
  transaction: ListingTransaction,
  homeTypes: readonly string[] = [],
  availableFields?: readonly string[] | null,
): Record<string, null> {
  const clears: Record<string, null> = {};
  const clearField = (field: SheetFieldKey) => {
    if (field === "property_type") {
      clears.home_type = null;
      clears.type = null;
      return;
    }
    for (const key of SHEET_FIELD_URL_KEYS[field] ?? []) clears[key] = null;
  };

  if (isMlsTransaction(transaction)) {
    for (const field of hiddenSheetFieldsForTransaction(schema, transaction)) {
      clearField(field);
    }
    for (const key of NON_MLS_URL_KEYS) clears[key] = null;
    return clears;
  }

  const allowed = allowedHomeTypes(schema, transaction, homeTypes);
  const visible = visibleSheetFields(schema, transaction, allowed, availableFields);
  for (const field of ALL_SHEET_FIELDS) {
    if (field === "property_type" || visible.has(field)) continue;
    clearField(field);
  }
  if (!isPropertyTypeApplicable(schema, transaction)) clears.home_type = null;
  clears.type = null;
  clears.has_open_house = null;
  clears.has_livestream = null;
  clears.sold_within_days = null;
  clears.listed_since = null;
  clears.structure_type = null;
  clears.status = null;
  return clears;
}

function sameDraft(a: Draft, b: Draft) {
  return (
    a.transaction === b.transaction &&
    a.priceMin === b.priceMin &&
    a.priceMax === b.priceMax &&
    a.beds === b.beds &&
    a.baths === b.baths &&
    a.homeTypes.join(",") === b.homeTypes.join(",") &&
    a.sort === b.sort &&
    a.status === b.status &&
    PANEL_FIELDS.every((field) => a[field.draft] === b[field.draft])
  );
}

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

  const urlQuery = paramGet(params, "search", "q");
  const [search, setSearch] = useState(urlQuery);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [panelTab, setPanelTab] = useState<PanelTab>("filters");
  const [draft, setDraft] = useState<Draft>(() => draftFromParams(params));
  const [postalError, setPostalError] = useState<string | null>(null);
  const debouncedSearch = useDebouncedValue(search, 400);
  const transaction = parseTransactionParam(params);
  // Inventory-wide facets (cached ~5 min) for precon / assignment: option
  // lists, range bounds and `available_fields` gating. MLS uses none.
  const appliedFacets = useTransactionFacets(transaction);
  const draftFacets = useTransactionFacets(draft.transaction);

  const paramKey = params.toString();
  const [lastParamKey, setLastParamKey] = useState(paramKey);
  if (paramKey !== lastParamKey) {
    setLastParamKey(paramKey);
    setSearch(urlQuery);
    if (!sheetOpen) setDraft(draftFromParams(params));
    setPostalError(null);
  }

  const baseline = draftFromParams(params);
  const dirty = !sameDraft(draft, baseline);

  useEffect(() => {
    if (!sheetOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setDraft(draftFromParams(params));
      setPanelTab("filters");
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [sheetOpen, params]);

  const update = (changes: Record<string, string | string[] | null>) => {
    const staged = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === "") {
        staged.delete(key);
      } else if (Array.isArray(value)) {
        staged.delete(key);
        for (const item of value) staged.append(key, item);
      } else {
        staged.set(key, value);
      }
    }
    staged.delete("page");
    const next = canonicalizeListingParams(staged);
    rememberLastSearch(parseListingSearch(next));
    navigate(`/listings?${next.toString()}`);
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

  const openSheet = () => {
    setDraft(draftFromParams(params));
    setPanelTab("filters");
    setPostalError(null);
    setSheetOpen(true);
  };

  const closeSheet = () => {
    setDraft(draftFromParams(params));
    setPanelTab("filters");
    setPostalError(null);
    setSheetOpen(false);
  };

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
          status: next === "sold" ? "Sold" : "Active",
          event: next === "sold" || !isMlsTransaction(next) ? "" : current.event,
          soldWithinDays: next === "sold" ? current.soldWithinDays : "",
          listedSince: next === "sold" ? "" : current.listedSince,
        },
        schema,
        next,
      );
    });
  };

  // MLS keeps today's chips; precon / assignment follow `property_type_applicable`.
  const draftPropertyTypeApplicable =
    isMlsTransaction(draft.transaction) ||
    isPropertyTypeApplicable(schema, draft.transaction);
  const draftSupportedHomeTypes: HomeTypeKey[] = isMlsTransaction(draft.transaction)
    ? (["detached", "semi", "townhouse", "condo"] as HomeTypeKey[])
    : supportedPropertyTypesFor(schema, draft.transaction);

  /** Level 2 change — non-MLS also drops fields that stop being visible. */
  const setDraftHomeTypes = (homeTypes: string[]) => {
    setDraft((current) => {
      const next = { ...current, homeTypes };
      return isMlsTransaction(current.transaction)
        ? next
        : clearHiddenDraftFields(
            next,
            schema,
            current.transaction,
            draftFacets?.availableFields,
          );
    });
  };

  const applySheet = () => {
    const postal = parsePostalList(draft.postal);
    if (postal.invalid.length > 0) {
      setPostalError(
        `Not a valid postal code: ${postal.invalid.join(", ")}. Use L7A or L7A 3K9.`,
      );
      setPanelTab("filters");
      return;
    }
    setPostalError(null);

    let { sqftMin, sqftMax } = draft;
    const sqftLo = Number(sqftMin);
    const sqftHi = Number(sqftMax);
    if (sqftMin && sqftMax && Number.isFinite(sqftLo) && Number.isFinite(sqftHi) && sqftLo > sqftHi) {
      [sqftMin, sqftMax] = [sqftMax, sqftMin];
    }

    let priceMin = draft.priceMin;
    let priceMax = draft.priceMax;
    const priceLo = Number(priceMin);
    const priceHi = Number(priceMax);
    if (
      priceMin &&
      priceMax &&
      Number.isFinite(priceLo) &&
      Number.isFinite(priceHi) &&
      priceLo > priceHi
    ) {
      [priceMin, priceMax] = [priceMax, priceMin];
    }

    const nextCity = draft.city.trim() || null;
    rememberPlace(nextCity);
    update({
      transaction_type: draft.transaction === "sale" ? null : draft.transaction,
      status:
        draft.transaction === "sold"
          ? "Sold"
          : draft.status && draft.status.toLowerCase() !== "active"
            ? draft.status
            : null,
      price_min: priceMin || null,
      price_max: priceMax || null,
      bedrooms: draft.beds || null,
      beds_min: draft.beds || null,
      bathrooms: draft.baths || null,
      baths_min: draft.baths || null,
      type: null,
      home_type: (() => {
        const types = isMlsTransaction(draft.transaction)
          ? draft.homeTypes
          : allowedHomeTypes(schema, draft.transaction, draft.homeTypes);
        return types.length ? types : null;
      })(),
      sort: draft.sort || null,
      city: nextCity,
      neighbourhood: draft.neighbourhood.trim() || null,
      postal_code: postal.codes.join(",") || null,
      sqft_min: sqftMin || null,
      sqft_max: sqftMax || null,
      lot_size_min: draft.lotSizeMin || null,
      lot_size_max: draft.lotSizeMax || null,
      garages_min: draft.garages || null,
      stories_min: draft.floors || null,
      basement: draft.basement || null,
      year_built_min: draft.yearBuiltMin || null,
      year_built_max: draft.yearBuiltMax || null,
      stories_max: draft.floorsMax || null,
      maintenance_fee_min: draft.feeMin || null,
      maintenance_fee_max: draft.feeMax || null,
      listed_since:
        draft.transaction === "sold" || !isMlsTransaction(draft.transaction)
          ? null
          : draft.listedSince || null,
      structure_type: isMlsTransaction(draft.transaction) ? draft.building || null : null,
      common_interest: draft.ownership || null,
      keywords:
        draft.keywords
          .split(",")
          .map((word) => word.trim())
          .filter(Boolean)
          .join(",") || null,
      sold_within_days: draft.transaction === "sold" ? draft.soldWithinDays || null : null,
      sales_stage: draft.transaction === "precon" ? draft.salesStage || null : null,
      developer_name: draft.transaction === "precon" ? draft.developerName.trim() || null : null,
      precon_property:
        draft.transaction === "assignment" ? draft.preconProperty || null : null,
      builder_name: draft.builderName.trim() || null,
      occupancy_year_min: draft.occupancyYearMin || null,
      occupancy_year_max: draft.occupancyYearMax || null,
      has_parking: draft.hasParking ? "1" : null,
      has_locker: draft.hasLocker ? "1" : null,
      has_open_house:
        !isMlsTransaction(draft.transaction) ||
        draft.transaction === "sold" ||
        draft.event !== "openHouse"
          ? null
          : "1",
      has_livestream:
        !isMlsTransaction(draft.transaction) ||
        draft.transaction === "sold" ||
        draft.event !== "livestream"
          ? null
          : "1",
      ...hiddenUrlClears(
        schema,
        draft.transaction,
        draft.homeTypes,
        draftFacets?.availableFields,
      ),
    });
    setSheetOpen(false);
    setPanelTab("filters");
  };

  const legacyRent = params.get("type") === "Rental";
  /** Tablet / desktop → centered dialog; phones → side sheet. */
  const useDialog = useMediaQuery("(min-width: 768px)");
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
      if ((transaction === "sale" || transaction === "rent") && status === "active") {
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
  const draftPriceOptions = priceOptionsForTransaction(schema, draft.transaction);
  const bedOptions = schema.option_sets.bedrooms;
  const bathOptions = schema.option_sets.bathrooms;
  const hasSemantic = Boolean(paramGet(params, "semantic", "ai"));
  const sortOptions = hasSemantic ? [RELEVANCE_SORT, ...LISTING_SORTS] : LISTING_SORTS;
  const draftSortOptions =
    hasSemantic || draft.sort === RELEVANCE_SORT.value
      ? [RELEVANCE_SORT, ...LISTING_SORTS]
      : LISTING_SORTS;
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
      status: next === "sold" ? "Sold" : null,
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
    if (next === "sold" && !user) {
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
        <Button variant="primary" size="md" className="flex-1" onClick={applySheet}>
          Show homes
        </Button>
      </div>
    );

  const filterBody = (
    <div id="listing-filter-sheet" className="space-y-5">
      <Tabs
        label="Filter panels"
        idBase="listing-filters"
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
          id="listing-filters-panel-ai"
          aria-labelledby="listing-filters-tab-ai"
          className="space-y-3"
        >
          <p className="text-caption text-ink-muted">
            Describe what you want in plain English — we turn it into filters.
          </p>
          <AiSearchBox variant="panel" current={listingQuery} onSearched={closeSheet} />
        </div>
      ) : (
        <div
          role="tabpanel"
          id="listing-filters-panel-filters"
          aria-labelledby="listing-filters-tab-filters"
          className="space-y-6"
        >
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Transaction type" htmlFor="sheet-transaction">
              <Select
                id="sheet-transaction"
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

            <Field label="Sort by" htmlFor="sheet-sort">
              <Select
                id="sheet-sort"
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
              id="sheet-price-min"
              label={`Min ${priceLabelForTransaction(schema, draft.transaction).toLowerCase()}`}
              placeholder="No min"
              value={draft.priceMin}
              options={draftPriceOptions}
              onChange={(next) => setDraft((d) => ({ ...d, priceMin: next }))}
            />

            <PanelPriceField
              id="sheet-price-max"
              label={`Max ${priceLabelForTransaction(schema, draft.transaction).toLowerCase()}`}
              placeholder="No max"
              value={draft.priceMax}
              options={draftPriceOptions}
              onChange={(next) => setDraft((d) => ({ ...d, priceMax: next }))}
            />

            <Field label="Bedrooms" htmlFor="sheet-beds">
              <Select
                id="sheet-beds"
                value={draft.beds}
                onChange={(event) => setDraft((d) => ({ ...d, beds: event.target.value }))}
              >
                <option value="">Any</option>
                {bedOptions.map((n) => (
                  <option key={n} value={String(n)}>
                    {n}+
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Bathrooms" htmlFor="sheet-baths">
              <Select
                id="sheet-baths"
                value={draft.baths}
                onChange={(event) => setDraft((d) => ({ ...d, baths: event.target.value }))}
              >
                <option value="">Any</option>
                {bathOptions.map((n) => (
                  <option key={n} value={String(n)}>
                    {n}+
                  </option>
                ))}
              </Select>
            </Field>
          </section>

          {draftPropertyTypeApplicable ? (
            <section className="space-y-3 border-t border-line pt-5">
              <h3 className="text-small font-semibold text-ink">Home type</h3>
              <div className="flex flex-wrap gap-2">
                <ChipToggle
                  active={draft.homeTypes.length === 0}
                  onClick={() => setDraftHomeTypes([])}
                >
                  All
                </ChipToggle>
                {draftSupportedHomeTypes.map((homeType) => {
                  const count = draftFacets?.propertyTypes[homeType];
                  return (
                    <ChipToggle
                      key={homeType}
                      active={draft.homeTypes.includes(homeType)}
                      onClick={() =>
                        setDraftHomeTypes(
                          draft.homeTypes.includes(homeType)
                            ? draft.homeTypes.filter((value) => value !== homeType)
                            : [...draft.homeTypes, homeType],
                        )
                      }
                    >
                      {HOME_TYPE_TO_UI[homeType] ?? homeType}
                      {typeof count === "number" ? (
                        <span className="ml-1 text-ink-muted">({formatNumber(count)})</span>
                      ) : null}
                    </ChipToggle>
                  );
                })}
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
              facets={draftFacets}
              postalError={postalError}
              clearPostalError={() => setPostalError(null)}
            />
          </section>
        </div>
      )}
    </div>
  );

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
  const eventsLabel =
    EVENT_OPTIONS.find((option) => option.value === eventsValue)?.label ?? "Events";
  const eventsActive = Boolean(eventsValue);

  return (
    <div className="space-y-3">
      {/* Search + Filters/Save on small screens; facet chips from md up. */}
      <div className="flex items-center gap-2">
        <form
          onSubmit={submitSearch}
          className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-control border border-line bg-surface pl-3.5 pr-1.5 shadow-card transition-colors focus-within:border-navy/35 focus-within:ring-2 focus-within:ring-navy/10 sm:h-13 sm:pl-4 sm:pr-2"
        >
          <SearchGlyph className="shrink-0 text-ink-muted" />
          <label htmlFor="listing-search-input" className="sr-only">
            Search by address, city, postal code, MLS number or keyword
          </label>
          <input
            id="listing-search-input"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Address, city, postal, MLS…"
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
              display={transactionLabel}
              active={transaction !== "sale"}
            >
              {(close) => (
                <FilterMenuPanel title="Transaction">
                  {TRANSACTION_OPTIONS.map((option) => (
                    <FilterChipOption
                      key={option.value}
                      selected={transaction === option.value}
                      onClick={() => {
                        setTransaction(option.value);
                        close();
                      }}
                    >
                      {option.label}
                    </FilterChipOption>
                  ))}
                </FilterMenuPanel>
              )}
            </FilterChipMenu>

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

            <FilterChipMenu
              id="bar-beds"
              label="Bedrooms"
              display={bedsActive ? `${beds}+ beds` : "Beds"}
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
              display={bathsActive ? `${baths}+ baths` : "Baths"}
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
          {appliedKeys
            .filter((key) => {
              if (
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
                      ? { poly: null, school: null, schoolKm: null }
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
                transaction === "sale"
                  ? "/listings"
                  : `/listings?transaction_type=${transaction}`,
              )
            }
            className="text-caption font-medium text-ink-muted underline underline-offset-2 transition-colors hover:text-ink"
          >
            Clear all
          </button>
        </div>
      )}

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

      {/* Portal out of sticky/blur so position:fixed binds to the viewport. */}
      {typeof document !== "undefined" &&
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
  facets,
  postalError,
  clearPostalError,
}: {
  draft: Draft;
  setDraft: Dispatch<SetStateAction<Draft>>;
  transaction: ListingTransaction;
  schema: FilterSchema;
  facets: TransactionFacets | null;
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
    facets?.availableFields,
  );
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
  const basementOptions = nonMls
    ? [{ value: "", label: "Any" }, ...schema.option_sets.precon_basement]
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
            (option) => option.value.toLowerCase() === bucket.value.toLowerCase(),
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
        return nonMls && facets?.cities.length ? (
          <FacetSelect
            id="sheet-city"
            label="City"
            value={draft.city}
            buckets={facets.cities}
            onChange={(city) => setDraft((d) => ({ ...d, city }))}
          />
        ) : (
          <Field label="City" htmlFor="sheet-city">
            <Input
              id="sheet-city"
              placeholder="e.g. Toronto"
              value={draft.city}
              onChange={(event) => setDraft((d) => ({ ...d, city: event.target.value }))}
            />
          </Field>
        );

      case "neighbourhood":
        return facets?.neighbourhoods.length ? (
          <FacetSelect
            id="sheet-neighbourhood"
            label="Neighbourhood"
            value={draft.neighbourhood}
            buckets={facets.neighbourhoods}
            onChange={(neighbourhood) => setDraft((d) => ({ ...d, neighbourhood }))}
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
              aria-describedby={postalError ? "sheet-postal-error" : "sheet-postal-hint"}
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
                placeholder={rangePlaceholder("No min", ranges?.area?.min)}
                value={draft.sqftMin}
                onChange={(event) => setDraft((d) => ({ ...d, sqftMin: event.target.value }))}
              />
              <NumericInput
                aria-label="Maximum square feet"
                min={0}
                max={100000}
                placeholder={rangePlaceholder("No max", ranges?.area?.max)}
                value={draft.sqftMax}
                onChange={(event) => setDraft((d) => ({ ...d, sqftMax: event.target.value }))}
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
                placeholder={rangePlaceholder("No min", ranges?.lotSize?.min)}
                value={draft.lotSizeMin}
                onChange={(event) => setDraft((d) => ({ ...d, lotSizeMin: event.target.value }))}
              />
              <NumericInput
                aria-label="Maximum lot size"
                min={0}
                max={10_000_000}
                placeholder={rangePlaceholder("No max", ranges?.lotSize?.max)}
                value={draft.lotSizeMax}
                onChange={(event) => setDraft((d) => ({ ...d, lotSizeMax: event.target.value }))}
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
                options={floorOptions}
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
                options={floorOptions}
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
        return (
          <YearBuiltFields
            yearBuiltMin={draft.yearBuiltMin}
            yearBuiltMax={draft.yearBuiltMax}
            onAgeChange={(age) => {
              const years = propertyAgeToYears(age);
              setDraft((d) => ({
                ...d,
                yearBuiltMin: years.min != null ? String(years.min) : "",
                yearBuiltMax: years.max != null ? String(years.max) : "",
              }));
            }}
            onYearMaxChange={(yearBuiltMax) =>
              setDraft((d) => ({
                ...d,
                // Age and “built before” are either/or — a typed year clears the age range.
                yearBuiltMin: "",
                yearBuiltMax,
              }))
            }
          />
        );

      case "building_type":
        return (
          <Field label="Building type" htmlFor="sheet-building">
            <Select
              id="sheet-building"
              value={draft.building}
              onChange={(event) => setDraft((d) => ({ ...d, building: event.target.value }))}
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
                placeholder={rangePlaceholder("No min", ranges?.maintenanceFee?.min)}
                value={draft.feeMin}
                onChange={(event) => setDraft((d) => ({ ...d, feeMin: event.target.value }))}
              />
              <NumericInput
                aria-label="Maximum monthly maintenance fee"
                min={0}
                max={100000}
                placeholder={rangePlaceholder("No max", ranges?.maintenanceFee?.max)}
                value={draft.feeMax}
                onChange={(event) => setDraft((d) => ({ ...d, feeMax: event.target.value }))}
              />
            </div>
          </fieldset>
        );

      case "has_parking":
      case "has_locker":
        // Parking + locker render together as one "Includes" chip row.
        return (
          <div className="space-y-1.5">
            <span className="block text-small font-medium text-ink">Includes</span>
            <div className="flex flex-wrap gap-2">
              {show("has_parking") ? (
                <ChipToggle
                  active={draft.hasParking === "1"}
                  onClick={() =>
                    setDraft((d) => ({ ...d, hasParking: d.hasParking ? "" : "1" }))
                  }
                >
                  Parking
                </ChipToggle>
              ) : null}
              {show("has_locker") ? (
                <ChipToggle
                  active={draft.hasLocker === "1"}
                  onClick={() =>
                    setDraft((d) => ({ ...d, hasLocker: d.hasLocker ? "" : "1" }))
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
              onChange={(event) => setDraft((d) => ({ ...d, salesStage: event.target.value }))}
            >
              <option value="">Any</option>
              {draft.salesStage &&
              !salesStageOptions.some((option) => option.value === draft.salesStage) ? (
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
            onChange={(developerName) => setDraft((d) => ({ ...d, developerName }))}
          />
        ) : (
          <Field label="Developer" htmlFor="sheet-developer">
            <Input
              id="sheet-developer"
              placeholder="Builder or developer name"
              value={draft.developerName}
              onChange={(event) => setDraft((d) => ({ ...d, developerName: event.target.value }))}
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
              onChange={(event) => setDraft((d) => ({ ...d, builderName: event.target.value }))}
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
              onChange={(event) => setDraft((d) => ({ ...d, preconProperty: event.target.value }))}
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

      case "listed_since":
        return (
          <Field label="Listed since" htmlFor="sheet-listed-since">
            <Input
              id="sheet-listed-since"
              type="date"
              value={draft.listedSince}
              onChange={(event) => setDraft((d) => ({ ...d, listedSince: event.target.value }))}
            />
          </Field>
        );

      case "sold_within_days":
        return (
          <Field label="Sold in last" htmlFor="sheet-sold-within">
            <Select
              id="sheet-sold-within"
              value={draft.soldWithinDays}
              onChange={(event) => setDraft((d) => ({ ...d, soldWithinDays: event.target.value }))}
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

      case "open_houses":
        return (
          <Field label="Events" htmlFor="sheet-events">
            <Select
              id="sheet-events"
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

  /** One-line value for a field when it is set (group header summary). */
  const summarize = (field: SheetFieldKey): string | null => {
    switch (field) {
      case "city":
        return draft.city.trim() || null;
      case "neighbourhood":
        return draft.neighbourhood.trim() || null;
      case "postal_code":
        return draft.postal.trim() ? formatPostalSummary(draft.postal) : null;
      case "sqft":
        return rangeSummary(draft.sqftMin, draft.sqftMax, formatNumber, " sq ft");
      case "land":
        return withPrefix("Lot ", rangeSummary(draft.lotSizeMin, draft.lotSizeMax, formatNumber, " sq ft"));
      case "garages":
        return draft.garages ? `${draft.garages}+ garages` : null;
      case "storeys":
        return rangeSummary(draft.floors, draft.floorsMax, String, " floors");
      case "basement": {
        if (!draft.basement) return null;
        const label =
          basementOptions.find((option) => option.value === draft.basement)?.label ??
          draft.basement;
        return `Basement: ${label}`;
      }
      case "year_built": {
        const min = draft.yearBuiltMin ? Number(draft.yearBuiltMin) : null;
        const max = draft.yearBuiltMax ? Number(draft.yearBuiltMax) : null;
        const preset = matchPropertyAgePreset(min, max);
        if (preset) return `Age ${preset.label}`;
        if (max !== null) return `Built ${max} or earlier`;
        if (min !== null) return `Built ${min} or later`;
        return null;
      }
      case "building_type":
        return draft.building || null;
      case "ownership":
        return draft.ownership || null;
      case "maintenance":
        return withPrefix("Fees ", rangeSummary(draft.feeMin, draft.feeMax, (n) => formatPrice(n), ""));
      case "has_parking":
        return draft.hasParking ? "Parking" : null;
      case "has_locker":
        return draft.hasLocker ? "Locker" : null;
      case "sales_stage":
        return draft.salesStage
          ? (SALES_STAGE_OPTIONS.find(
              (option) => option.value.toLowerCase() === draft.salesStage.toLowerCase(),
            )?.label ?? draft.salesStage)
          : null;
      case "developer_name":
        return draft.developerName.trim() || null;
      case "builder_name":
        return draft.builderName.trim() || null;
      case "precon_property":
        return draft.preconProperty ? `Project #${draft.preconProperty}` : null;
      case "occupancy_year":
        return withPrefix(
          "Occupancy ",
          rangeSummary(draft.occupancyYearMin, draft.occupancyYearMax, String, ""),
        );
      case "listed_since":
        return draft.listedSince ? `Listed since ${draft.listedSince}` : null;
      case "sold_within_days":
        return draft.soldWithinDays ? `Sold in last ${draft.soldWithinDays} days` : null;
      case "open_houses":
        return draft.event
          ? (EVENT_OPTIONS.find((option) => option.value === draft.event)?.label ?? null)
          : null;
      case "keywords":
        return keywordSummary(draft.keywords);
      default:
        return null;
    }
  };

  // Groups follow whatever the schema made visible for this transaction +
  // home types; a group with no visible field is not rendered at all.
  const groups = FILTER_GROUPS.map((group) => {
    const fields = group.fields.filter(
      (field) => show(field) && !(field === "open_houses" && isSold),
    );
    const summaries = fields
      .map(summarize)
      .filter((value): value is string => Boolean(value));
    return {
      ...group,
      title:
        group.id === "project" && transaction === "assignment" ? "Assignment" : group.title,
      fields,
      summaries,
    };
  }).filter((group) => group.fields.length > 0);

  // Open the first group plus any group that already has a value.
  const [openGroups, setOpenGroups] = useState<Set<FilterGroupId>>(
    () =>
      new Set(
        groups
          .filter((group, index) => index === 0 || group.summaries.length > 0)
          .map((group) => group.id),
      ),
  );
  const toggleGroup = (id: FilterGroupId) =>
    setOpenGroups((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="divide-y divide-line overflow-hidden rounded-control border border-line">
      {groups.map((group) => {
        const open = openGroups.has(group.id);
        const panelId = `filter-group-${group.id}`;
        // Parking + locker share one block; render it once.
        const blocks = group.fields.filter(
          (field) => !(field === "has_locker" && group.fields.includes("has_parking")),
        );
        return (
          <section key={group.id} className="bg-surface">
            <button
              type="button"
              aria-expanded={open}
              aria-controls={panelId}
              onClick={() => toggleGroup(group.id)}
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-surface-alt focus-visible:outline-1 focus-visible:-outline-offset-2 focus-visible:outline-navy/40"
            >
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="text-small font-semibold text-ink">{group.title}</span>
                  {group.summaries.length > 0 ? (
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-navy px-1.5 text-caption font-medium text-white">
                      {group.summaries.length}
                    </span>
                  ) : null}
                </span>
                <span className="mt-0.5 block truncate text-caption text-ink-muted">
                  {group.summaries.length > 0
                    ? group.summaries.join(" · ")
                    : group.fields
                        .filter((field) => field !== "has_locker" || !group.fields.includes("has_parking"))
                        .map((field) => FIELD_SHORT_LABELS[field])
                        .join(", ")}
                </span>
              </span>
              <svg
                aria-hidden="true"
                viewBox="0 0 20 20"
                className={cn(
                  "h-4 w-4 shrink-0 text-ink-muted transition-transform",
                  open && "rotate-180",
                )}
              >
                <path
                  d="M5 7.5 10 12.5 15 7.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            {open ? (
              <div id={panelId} className="grid grid-cols-1 gap-4 px-4 pb-5 pt-1 sm:grid-cols-2">
                {blocks.map((field) => (
                  <div
                    key={field}
                    className={WIDE_FIELDS.has(field) ? "sm:col-span-2" : undefined}
                  >
                    {renderField(field)}
                  </div>
                ))}
              </div>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}

type FilterGroupId = "location" | "size" | "building" | "project" | "listing" | "keywords";

/**
 * Filter-sheet groups, in display order. Membership is fixed; which fields
 * (and therefore which groups) show is decided per transaction + home type by
 * the schema, so these work for every transaction without per-case lists.
 */
const FILTER_GROUPS: ReadonlyArray<{
  id: FilterGroupId;
  title: string;
  fields: readonly SheetFieldKey[];
}> = [
  { id: "location", title: "Location", fields: ["city", "neighbourhood", "postal_code"] },
  {
    id: "size",
    title: "Size & layout",
    fields: ["sqft", "land", "storeys", "garages", "basement"],
  },
  {
    id: "building",
    title: "Building & fees",
    fields: ["building_type", "ownership", "year_built", "maintenance", "has_parking", "has_locker"],
  },
  {
    id: "project",
    title: "Project",
    fields: ["sales_stage", "occupancy_year", "developer_name", "builder_name", "precon_property"],
  },
  {
    id: "listing",
    title: "Listing activity",
    fields: ["listed_since", "sold_within_days", "open_houses"],
  },
  { id: "keywords", title: "Keywords", fields: ["keywords"] },
];

/** Fields that take the full row inside a group (ranges, chip rows, pickers). */
const WIDE_FIELDS: ReadonlySet<SheetFieldKey> = new Set<SheetFieldKey>([
  "sqft",
  "land",
  "storeys",
  "basement",
  "year_built",
  "maintenance",
  "occupancy_year",
  "has_parking",
  "has_locker",
  "keywords",
]);

/** Collapsed-group hint: what the group contains when nothing is set yet. */
const FIELD_SHORT_LABELS: Record<SheetFieldKey, string> = {
  property_type: "Home type",
  city: "City",
  neighbourhood: "Neighbourhood",
  postal_code: "Postal code",
  sqft: "Size",
  land: "Lot size",
  storeys: "Floors",
  garages: "Garages",
  basement: "Basement",
  building_type: "Building type",
  ownership: "Ownership",
  year_built: "Age",
  maintenance: "Fees",
  has_parking: "Parking",
  has_locker: "Locker",
  tax: "Tax",
  sales_stage: "Sales stage",
  occupancy_year: "Occupancy",
  developer_name: "Developer",
  builder_name: "Builder",
  precon_property: "Project ID",
  listed_since: "Listed since",
  sold_within_days: "Sold in last",
  open_houses: "Events",
  keywords: "Keywords",
};

function rangeSummary(
  min: string,
  max: string,
  format: (value: number) => string,
  unit: string,
): string | null {
  const lo = min ? Number(min) : null;
  const hi = max ? Number(max) : null;
  if (lo !== null && hi !== null) return `${format(lo)}–${format(hi)}${unit}`;
  if (lo !== null) return `${format(lo)}+${unit}`;
  if (hi !== null) return `Up to ${format(hi)}${unit}`;
  return null;
}

function withPrefix(prefix: string, value: string | null): string | null {
  return value ? `${prefix}${value}` : null;
}

function formatPostalSummary(value: string): string {
  const codes = splitKeywords(value);
  return codes.length > 2 ? `${codes.slice(0, 2).join(", ")} +${codes.length - 2}` : codes.join(", ");
}

/** Preset labels + custom words, matching what KeywordPicker shows as selected. */
function keywordSummary(value: string): string | null {
  const tokens = splitKeywords(value);
  if (!tokens.length) return null;
  const lower = new Set(tokens.map((token) => token.toLowerCase()));
  const presets = KEYWORD_OPTIONS.filter((option) =>
    presetTokens(option).every((token) => lower.has(token)),
  );
  const covered = new Set(presets.flatMap(presetTokens));
  const labels = [
    ...presets.map((option) => option.label),
    ...tokens.filter((token) => !covered.has(token.toLowerCase())),
  ];
  return labels.length > 3 ? `${labels.slice(0, 3).join(", ")} +${labels.length - 3}` : labels.join(", ");
}

/** Facets for precon / assignment (null for MLS or on failure). */
function useTransactionFacets(transaction: ListingTransaction): TransactionFacets | null {
  const nonMls = !isMlsTransaction(transaction);
  const { data } = useMlsQuery<TransactionFacets | null>(
    ["listings", "facets", transaction],
    () => (nonMls ? getTransactionFacets(transaction) : Promise.resolve(null)),
    null,
  );
  return nonMls ? (data ?? null) : null;
}

function rangePlaceholder(base: string, bound: number | null | undefined): string {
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
  const match = buckets.find((bucket) => bucket.value.toLowerCase() === value.toLowerCase());
  const selected = match?.value ?? value;
  return (
    <Field label={label} htmlFor={id}>
      <Select id={id} value={selected} onChange={(event) => onChange(event.target.value)}>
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

/** Property age dropdown + optional “built in or before” — mutually exclusive. */
function YearBuiltFields({
  yearBuiltMin,
  yearBuiltMax,
  onAgeChange,
  onYearMaxChange,
  ageId = "sheet-property-age",
  yearId = "sheet-year-max",
}: {
  yearBuiltMin: string;
  yearBuiltMax: string;
  onAgeChange: (age: PropertyAgeId | "") => void;
  onYearMaxChange: (year: string) => void;
  ageId?: string;
  yearId?: string;
}) {
  const min = yearBuiltMin ? Number(yearBuiltMin) : null;
  const max = yearBuiltMax ? Number(yearBuiltMax) : null;
  const age = matchPropertyAgePreset(min, max);
  const ageValue = age?.id ?? "";
  // When an age range owns max, keep the free-form field empty so the UI reads either/or.
  const yearMaxDisplay = age ? "" : yearBuiltMax;

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-start">
      <Field label="Property age" htmlFor={ageId}>
        <Select
          id={ageId}
          value={ageValue}
          onChange={(event) => onAgeChange(event.target.value as PropertyAgeId | "")}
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
        htmlFor={yearId}
        hint={
          age
            ? "Clear property age to set a specific year."
            : "Few listings publish a year built."
        }
      >
        <NumericInput
          id={yearId}
          min={1800}
          max={2100}
          placeholder="Any year"
          value={yearMaxDisplay}
          disabled={Boolean(age)}
          onChange={(event) => onYearMaxChange(event.target.value)}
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
        {options.map((option) => (
          <ChipToggle
            key={option}
            disabled={isDisabled?.(option)}
            className={cn(
              isDisabled?.(option) ? "cursor-not-allowed opacity-50 hover:border-line hover:text-ink-muted" : "",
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

function splitKeywords(value: string): string[] {
  return value.split(",").map((part) => part.trim()).filter(Boolean);
}

function presetTokens(option: { value: string }): string[] {
  return splitKeywords(option.value).map((token) => token.toLowerCase());
}

/**
 * Multi-select keyword picker. The stored value stays a comma-separated string
 * (same `keywords` URL param, OR'ed server-side) — presets expand to their
 * synonym tokens and custom phrases are appended as-is.
 */
function KeywordPicker({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (next: string) => void;
}) {
  const [text, setText] = useState("");
  const tokens = splitKeywords(value);
  const lower = new Set(tokens.map((token) => token.toLowerCase()));

  const activePresets = KEYWORD_OPTIONS.filter((option) =>
    presetTokens(option).every((token) => lower.has(token)),
  );
  const covered = new Set(activePresets.flatMap(presetTokens));
  const custom = tokens.filter((token) => !covered.has(token.toLowerCase()));

  function commit(next: string[]) {
    const seen = new Set<string>();
    const unique = next.filter((token) => {
      const key = token.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    onChange(unique.join(","));
  }

  function togglePreset(option: { value: string }) {
    const optionTokens = presetTokens(option);
    if (optionTokens.every((token) => lower.has(token))) {
      const drop = new Set(optionTokens);
      commit(tokens.filter((token) => !drop.has(token.toLowerCase())));
    } else {
      commit([...tokens, ...splitKeywords(option.value)]);
    }
  }

  function addCustom() {
    // The API ignores single-character terms, so don't offer them as chips.
    const added = text
      .split(",")
      .map((part) => part.trim())
      .filter((part) => part.length > 1);
    if (added.length === 0) return;
    commit([...tokens, ...added]);
    setText("");
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {KEYWORD_OPTIONS.map((option) => (
          <ChipToggle
            key={option.value}
            active={activePresets.includes(option)}
            onClick={() => togglePreset(option)}
          >
            {option.label}
          </ChipToggle>
        ))}
      </div>

      {custom.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {custom.map((token) => (
            <button
              key={token}
              type="button"
              onClick={() =>
                commit(tokens.filter((item) => item.toLowerCase() !== token.toLowerCase()))
              }
              className="inline-flex items-center gap-1.5 rounded-full border border-navy bg-navy-tint px-3 py-1 text-caption font-medium text-ink"
              aria-label={`Remove keyword ${token}`}
            >
              {token}
              <span aria-hidden="true" className="text-ink-muted">
                ×
              </span>
            </button>
          ))}
        </div>
      ) : null}

      <div className="flex gap-2">
        <Input
          id={id}
          value={text}
          placeholder="Type a keyword and press Enter"
          maxLength={60}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === ",") {
              event.preventDefault();
              addCustom();
            }
          }}
        />
        <Button variant="secondary" onClick={addCustom} disabled={!text.trim()}>
          Add
        </Button>
      </div>

      {tokens.length > 0 ? (
        <button
          type="button"
          onClick={() => onChange("")}
          className="text-caption font-medium text-ink-muted underline-offset-2 hover:text-navy hover:underline"
        >
          Clear keywords
        </button>
      ) : null}
    </div>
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
      return `Ownership: ${value}`;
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
      const km = params.get("schoolKm")?.trim();
      return km ? `Near ${school} (${km} km)` : `Near ${school}`;
    }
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
