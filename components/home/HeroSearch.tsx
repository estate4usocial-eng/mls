"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode, type FormEvent } from "react";
import { getFilterSchema, type PropertyTypeOption } from "@/lib/api/properties";
import { useMlsQuery } from "@/lib/queries/useMlsQuery";
import {
  ALL_HOME_TYPES,
  DEFAULT_FILTER_SCHEMA,
  hasPriceFilter,
  isMlsTransaction,
  isPropertyTypeApplicable,
  priceLabelForTransaction,
  priceOptionsKeyForTransaction,
  supportedPropertyTypesFor,
  type FilterSchema,
} from "@/lib/search/filterSchema";
import type { HomeTypeKey, ListingTransaction } from "@/lib/types/domain";
import { AiSearchBox, SparkleIcon } from "@/components/search/AiSearchBox";
import { Button } from "@/components/ui/Button";
import { SearchInput } from "@/components/ui/Field";
import { Tabs, tabPanelProps } from "@/components/ui/Tabs";
import {
  isHeroCountValue,
  isHeroIntentValue,
  isHeroPriceValue,
  isHeroPropertyTypeValue,
  readHeroOptions,
  type HeroIntentValue,
  type HeroOption,
} from "@/lib/site/heroFilters";
import { usePropertyTypes } from "@/lib/queries/properties";
import { homeTypeChoices, propertyTypeChoices } from "@/lib/search/facetChoices";
import { searchCopy } from "@/lib/search/searchCopy";
import { listOf } from "@/lib/site/read";
import { matchKnownCity } from "@/lib/constants/cities";
import { rememberLastSearch } from "@/lib/personalize/lastSearch";
import { cityFromText, rememberPlace } from "@/lib/personalize/places";
import { looksLikePostal, parsePostalList } from "@/lib/utils/postal";
import { listingsPathFor, parseListingSearch } from "@/lib/utils/searchParams";

const HERO_TABS_ID = "hero-search";

const DEFAULT_TRY_PROMPTS = [
  "3 bed condo under $900K near a subway in Toronto",
  "Family home in Oakville with a big backyard and double garage",
  "2 bedroom rental downtown under $3,000/month with parking",
  "Detached house in Vaughan with a basement apartment",
];

const DEFAULT_INTENTS: HeroOption[] = [
  { value: "all", label: "All" },
  { value: "buy", label: "For Sale" },
  { value: "rent", label: "Rent" },
  { value: "sold", label: "Sold" },
];

/** Preconstruction and Assignments have their own pages (nav bar), not hero intents. */
const PROJECT_INTENTS = new Set(["precon", "assignment"]);

const DEFAULT_PROPERTY_TYPES: HeroOption[] = [
  { value: "Detached", label: "Detached" },
  { value: "Semi-Detached", label: "Semi-Detached" },
  { value: "Townhome", label: "Townhome" },
  { value: "Condo", label: "Condo" },
];

const DEFAULT_SALE_PRICES: HeroOption[] = [
  { value: "", label: "Price" },
  { value: "0-500000", label: "Under $500K" },
  { value: "500000-800000", label: "$500K – $800K" },
  { value: "800000-1200000", label: "$800K – $1.2M" },
  { value: "1200000-2000000", label: "$1.2M – $2M" },
  { value: "2000000-", label: "$2M+" },
];

const DEFAULT_RENT_PRICES: HeroOption[] = [
  { value: "", label: "Price" },
  { value: "0-2000", label: "Under $2,000/mo" },
  { value: "2000-3000", label: "$2,000 – $3,000/mo" },
  { value: "3000-4000", label: "$3,000 – $4,000/mo" },
  { value: "4000-", label: "$4,000+/mo" },
];

const DEFAULT_BED_OPTIONS: HeroOption[] = [
  { value: "", label: "Bedrooms" },
  { value: "1", label: "1+ beds" },
  { value: "2", label: "2+ beds" },
  { value: "3", label: "3+ beds" },
  { value: "4", label: "4+ beds" },
  { value: "5", label: "5+ beds" },
];

const DEFAULT_BATH_OPTIONS: HeroOption[] = [
  { value: "", label: "Bathrooms" },
  { value: "1", label: "1+ baths" },
  { value: "2", label: "2+ baths" },
  { value: "3", label: "3+ baths" },
  { value: "4", label: "4+ baths" },
  { value: "5", label: "5+ baths" },
];

/** `transaction_type` per intent; For Sale is the /listings default. */
const INTENT_QUERY: Record<HeroIntentValue, { tx?: string }> = {
  all: { tx: "all" },
  buy: { tx: "sale" },
  rent: { tx: "rent" },
  sold: { tx: "sold" },
  precon: { tx: "precon" },
  assignment: { tx: "assignment" },
};

/** Hero intent -> the /listings transaction whose filter rules apply. */
const INTENT_TRANSACTION: Record<HeroIntentValue, ListingTransaction> = {
  all: "all",
  buy: "sale",
  rent: "rent",
  sold: "sold",
  precon: "precon",
  assignment: "assignment",
};

/** Hero property-type option value -> `home_type` URL value. */
const HOME_TYPE_FOR: Record<string, HomeTypeKey> = {
  Detached: "detached",
  "Semi-Detached": "semi",
  Townhome: "townhouse",
  Condo: "condo",
};

/** Built-in labels win for MLS intents (older Studio saves used "Buy"). */
const INTENT_LABEL: Partial<Record<HeroIntentValue, string>> = {
  all: "All",
  buy: "For Sale",
  rent: "Rent",
  sold: "Sold",
};

const INTENT_HINT: Record<ListingTransaction, string> = {
  all: "Search everything: for sale, for rent and sold",
  sale: "Filter live MLS® data by location, price, beds and baths",
  rent: "Filter live MLS® rentals by location, rent, beds and baths",
  sold: "Recent MLS® sales by location, price, beds and baths",
  precon: "New-construction projects by location, price, beds and baths",
  assignment: "Assignment sales by location, asking price, beds and baths",
};

/**
 * Studio's saved intents (its order and labels), then any built-in intent the
 * save predates. "All" always leads (it is the default) unless Studio saved it
 * somewhere. Preconstruction / Assignments are dropped even when saved.
 */
function withAllIntents(allSaved: HeroOption[]): HeroOption[] {
  const saved = allSaved.filter((row) => !PROJECT_INTENTS.has(row.value));
  const seen = new Set(saved.map((row) => row.value));
  const missing = DEFAULT_INTENTS.filter((row) => !seen.has(row.value));
  const lead = missing.filter((row) => row.value === "all");
  const rest = missing.filter((row) => row.value !== "all");
  return [...lead, ...saved, ...rest];
}

/**
 * Home types to offer for a transaction, as `home_type` values: every property
 * type the database has listings of. When those cannot be loaded, and for
 * projects: Studio's list, limited to what the transaction accepts.
 */
function typeOptionsFor(
  schema: FilterSchema,
  transaction: ListingTransaction,
  options: HeroOption[],
  types: PropertyTypeOption[] | null,
): HeroOption[] {
  const mls = isMlsTransaction(transaction);
  if (mls && types) return propertyTypeChoices(types, [], []).map(({ value, label }) => ({ value, label }));
  if (!mls && !isPropertyTypeApplicable(schema, transaction)) return [];
  const supported = new Set<string>(
    mls ? ALL_HOME_TYPES : supportedPropertyTypesFor(schema, transaction),
  );
  const labels = new Map<string, string>();
  for (const row of options) {
    const homeType = HOME_TYPE_FOR[row.value];
    if (homeType && supported.has(homeType)) labels.set(homeType, row.label);
  }
  return homeTypeChoices([...labels.keys()], null, []).map(({ value, label }) => ({
    value,
    label: labels.get(value) ?? label,
  }));
}

type HeroMode = "ai" | "filters";

/**
 * Hero search: AI search (a sentence → filters) or the classic filter form.
 * Both land on the same /listings URL-driven results page.
 */
export function HeroSearch({ content }: { content?: Record<string, unknown> } = {}) {
  const [mode, setMode] = useState<HeroMode>("ai");
  const tryPrompts = listOf<string>(content, "tryPrompts", DEFAULT_TRY_PROMPTS).filter(
    (prompt) => typeof prompt === "string" && prompt.trim().length > 0,
  );

  return (
    <div className="w-full max-w-[540px] rounded-surface bg-surface p-4 shadow-pop sm:p-6 lg:p-7">
      <Tabs
        label="Search mode"
        idBase={HERO_TABS_ID}
        variant="segmented"
        size="sm"
        value={mode}
        onChange={setMode}
        className="mb-4 w-full [&>button]:flex-1 [&>button]:justify-center sm:mb-5"
        items={[
          {
            id: "ai",
            label: (
              <span className="inline-flex items-center gap-1.5">
                <SparkleIcon className={mode === "ai" ? "text-gold" : "text-gold-deep"} />
                AI Search
              </span>
            ),
          },
          { id: "filters", label: "Filters" },
        ]}
      />

      {mode === "ai" ? (
        <div {...tabPanelProps(HERO_TABS_ID, "ai")} className="outline-none">
          <header className="mb-4 space-y-1.5">
            <h2 className="text-h3 text-ink">Describe the home you want</h2>
            <p className="text-small leading-relaxed text-ink-muted">
              Plain English works — we turn it into filters you can adjust.
            </p>
          </header>
          <AiSearchBox
            variant="hero"
            examples={tryPrompts.length > 0 ? tryPrompts : DEFAULT_TRY_PROMPTS}
          />
        </div>
      ) : (
        <div {...tabPanelProps(HERO_TABS_ID, "filters")} className="outline-none">
          <FilterSearch content={content} />
        </div>
      )}
    </div>
  );
}

/**
 * The classic filter form.
 *
 * Every control writes a real query param that `parseListingParams` reads, so
 * the resulting /listings URL is shareable and the back button behaves. Option
 * lists come from Studio (hero content) with hard fallbacks.
 */
function FilterSearch({ content }: { content?: Record<string, unknown> }) {
  const router = useRouter();
  const intents = withAllIntents(
    readHeroOptions(content, "intents", DEFAULT_INTENTS, isHeroIntentValue),
  );
  const { data: schema = DEFAULT_FILTER_SCHEMA } = useMlsQuery<FilterSchema>(
    ["listings", "filter-schema"],
    () => getFilterSchema(),
    DEFAULT_FILTER_SCHEMA,
  );
  const propertyTypes = readHeroOptions(
    content,
    "propertyTypes",
    DEFAULT_PROPERTY_TYPES,
    isHeroPropertyTypeValue,
  ).filter((row) => row.value);
  const salePrices = readHeroOptions(content, "salePrices", DEFAULT_SALE_PRICES, isHeroPriceValue);
  const rentPrices = readHeroOptions(content, "rentPrices", DEFAULT_RENT_PRICES, isHeroPriceValue);
  const bedOptions = readHeroOptions(content, "bedOptions", DEFAULT_BED_OPTIONS, isHeroCountValue);
  const bathOptions = readHeroOptions(content, "bathOptions", DEFAULT_BATH_OPTIONS, isHeroCountValue);

  const defaultIntent = (intents.find((row) => row.value === "all")?.value ??
    intents.find((row) => row.value === "buy")?.value ??
    intents[0]?.value ??
    "all") as HeroIntentValue;

  const [intent, setIntent] = useState<HeroIntentValue>(defaultIntent);
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const [price, setPrice] = useState("");
  const [beds, setBeds] = useState("");
  const [baths, setBaths] = useState("");

  const transaction = INTENT_TRANSACTION[intent] ?? "all";
  const types = usePropertyTypes(`transaction_type=${transaction}`, isMlsTransaction(transaction));
  const typesLoading = isMlsTransaction(transaction) && types.isPending;
  const typeOptions = typesLoading ? [] : typeOptionsFor(schema, transaction, propertyTypes, types.data ?? null);
  const showTypes = typesLoading || typeOptions.length > 0;
  const priceKey = priceOptionsKeyForTransaction(schema, transaction);
  const prices = priceKey === "price_rent" ? rentPrices : salePrices;
  const priceLabel = priceLabelForTransaction(schema, transaction);
  // Stale picks (e.g. a type the new transaction doesn't support) never reach the URL.
  const activeType = typeOptions.some((row) => row.value === type) ? type : "";
  // "All" mixes sale prices and monthly rents, so it has no price filter.
  const showPrice = hasPriceFilter(transaction);
  const activePrice = showPrice && prices.some((row) => row.value === price) ? price : "";
  // Transaction, type, price, beds, baths and "More filters": an odd count
  // lets "More filters" take the full last row.
  const controlCount = 4 + (showTypes ? 1 : 0) + (showPrice ? 1 : 0);

  function changeIntent(value: string) {
    if (!isHeroIntentValue(value)) return;
    const next = INTENT_TRANSACTION[value];
    if (priceOptionsKeyForTransaction(schema, next) !== priceKey) setPrice("");
    setIntent(value);
  }

  function buildHref({ openFilters = false }: { openFilters?: boolean } = {}) {
    const params = new URLSearchParams();
    const active = INTENT_QUERY[intent] ?? INTENT_QUERY.all;

    const term = query.trim();
    if (term && looksLikePostal(term)) {
      params.set("postal_code", parsePostalList(term).codes.join(","));
    } else if (term) {
      const city = matchKnownCity(term);
      if (city) params.set("city", city);
      else params.set("search", term);
    }
    if (active.tx) params.set("transaction_type", active.tx);
    if (activeType) params.set("home_type", activeType);

    if (activePrice) {
      const [min, max] = activePrice.split("-");
      if (min) params.set("price_min", min);
      if (max) params.set("price_max", max);
    }
    if (beds) params.set("beds_min", beds);
    if (baths) params.set("baths_min", baths);
    // /listings opens its Filters panel for this flag, then removes it.
    if (openFilters) params.set("filters", "open");

    const qs = params.toString();
    const path = listingsPathFor(active.tx === "precon" || active.tx === "assignment" ? active.tx : null);
    return `${path}?${qs}`;
  }

  function rememberHeroSearch() {
    rememberPlace(cityFromText(query));
    const href = buildHref();
    const qs = href.includes("?") ? href.slice(href.indexOf("?") + 1) : "";
    if (qs) rememberLastSearch(parseListingSearch(qs));
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    rememberHeroSearch();
    router.push(buildHref());
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-5">
      <header>
        <h2 className="text-[1.05rem] font-semibold leading-snug text-ink sm:text-h3">Search homes</h2>
        <p className="mt-1 text-caption leading-relaxed text-ink-muted sm:text-small">
          {INTENT_HINT[transaction]}
        </p>
      </header>

      <SearchInput
        size="md"
        label={
          transaction === "all"
            ? "Search by address, city, neighbourhood, project or MLS® number"
            : isMlsTransaction(transaction)
              ? "Search by city, neighbourhood, postal code or MLS® number"
              : searchCopy(transaction).label
        }
        value={query}
        onValueChange={setQuery}
        placeholder={
          transaction === "all"
            ? "Address, city, project or MLS®"
            : isMlsTransaction(transaction)
              ? "City, neighbourhood, postal code or MLS®"
              : searchCopy(transaction).placeholder
        }
      />

      <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
        <HeroSelect label="Transaction type" value={intent} onChange={changeIntent}>
          {intents.map((item) => (
            <option key={item.value} value={item.value}>
              {INTENT_LABEL[item.value as HeroIntentValue] ?? item.label}
            </option>
          ))}
        </HeroSelect>

        {showTypes && (
          <HeroSelect label="Property type" value={activeType} onChange={setType}>
            <option value="">Property Type</option>
            {typeOptions.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </HeroSelect>
        )}

        {showPrice && (
          <HeroSelect label={priceLabel} value={activePrice} onChange={setPrice}>
            {prices.map((item) => (
              <option key={`${item.value}-${item.label}`} value={item.value}>
                {item.value === "" ? priceLabel : item.label}
              </option>
            ))}
          </HeroSelect>
        )}

        <HeroSelect label="Bedrooms" value={beds} onChange={setBeds}>
          {bedOptions.map((item) => (
            <option key={`${item.value}-${item.label}`} value={item.value}>
              {item.label}
            </option>
          ))}
        </HeroSelect>

        <HeroSelect label="Bathrooms" value={baths} onChange={setBaths}>
          {bathOptions.map((item) => (
            <option key={`${item.value}-${item.label}`} value={item.value}>
              {item.label}
            </option>
          ))}
        </HeroSelect>

        <div className={controlCount % 2 === 1 ? "relative col-span-2" : "relative"}>
          <button
            type="button"
            onClick={() => {
              rememberHeroSearch();
              router.push(buildHref({ openFilters: true }));
            }}
            className="flex h-11 w-full items-center rounded-control border border-line bg-surface px-3.5 pr-8 text-left text-control text-ink transition-colors hover:border-gold focus:border-navy/35 focus:outline-none focus:ring-2 focus:ring-navy/10"
          >
            More filters
          </button>
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted">
            <Chevron />
          </span>
        </div>
      </div>

      <Button type="submit" variant="primary" size="md" block>
        Search properties
        <svg width="16" height="16" viewBox="0 0 18 18" fill="none" aria-hidden="true">
          <path
            d="M3.75 9H14.25M9 3.75L14.25 9L9 14.25"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </Button>
    </form>
  );
}

function HeroSelect({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <div className="relative">
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 w-full cursor-pointer appearance-none rounded-control border border-line bg-surface px-3.5 pr-8 text-control text-ink transition-colors hover:border-gold focus:border-navy/35 focus:outline-none focus:ring-2 focus:ring-navy/10"
      >
        {children}
      </select>
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted">
        <Chevron />
      </span>
    </div>
  );
}

function Chevron() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M4 6L8 10L12 6"
        stroke="currentColor"
        strokeWidth="1.33"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

