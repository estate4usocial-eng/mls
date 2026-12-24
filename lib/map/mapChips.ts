import { areaByKey, joinCities, splitCities } from "@/lib/constants/areas";
import { basementChips } from "@/lib/search/basement";
/**
 * Removable filter chips for map search chrome.
 * Labels mirror describeCriteria(); keys drive clearMapChip().
 */

import { matchPropertyAgePreset } from "@/lib/search/listingFilterOptions";
import type { ListingQuery } from "@/lib/types/domain";
import { formatPostal } from "@/lib/utils/postal";
import { formatPriceCompact } from "@/lib/utils/format";
import { backendStatusGroup, STATUS_TABS } from "@/lib/utils/status";

export type MapChip = {
  key: string;
  label: string;
};

export function mapSearchChips(query: ListingQuery): MapChip[] {
  const chips: MapChip[] = [];
  if (query.search) chips.push({ key: "search", label: `"${query.search}"` });
  const area = areaByKey(query.area);
  if (area) chips.push({ key: "area", label: area.label });
  // One chip per chosen city, each removable on its own.
  for (const name of splitCities(query.city)) chips.push({ key: `city:${name}`, label: name });
  if (query.transaction === "all") chips.push({ key: "transaction", label: "For sale & rent" });
  if (query.transaction === "rent") chips.push({ key: "transaction", label: "For rent" });
  for (const code of query.postalCodes ?? []) {
    chips.push({ key: `postal:${code}`, label: formatPostal(code) });
  }
  if (query.polygon?.length) {
    chips.push({
      key: "polygon",
      label: query.schoolLabel
        ? query.schoolBoundary
          ? `Boundary · ${query.schoolLabel}`
          : `Near ${query.schoolLabel}${query.schoolKm ? ` (${query.schoolKm} km)` : ""}`
        : "Drawn area",
    });
  }
  if (query.status) {
    const group = backendStatusGroup(query.status);
    chips.push({
      key: "status",
      label: STATUS_TABS.find((tab) => tab.group === group)?.label ?? query.status,
    });
  }
  if (query.livestream) chips.push({ key: "livestream", label: "Livestreams only" });
  else if (query.openHouse) chips.push({ key: "openHouse", label: "Open houses only" });
  if (query.type) chips.push({ key: "type", label: query.type });
  if (query.priceMin && query.priceMax) {
    chips.push({
      key: "price",
      label: `${formatPriceCompact(query.priceMin)} – ${formatPriceCompact(query.priceMax)}`,
    });
  } else if (query.priceMin) {
    chips.push({ key: "price", label: `From ${formatPriceCompact(query.priceMin)}` });
  } else if (query.priceMax) {
    chips.push({ key: "price", label: `Under ${formatPriceCompact(query.priceMax)}` });
  }
  if (query.bedsMin) chips.push({ key: "beds", label: `${query.bedsMin}+ beds` });
  if (query.bedsPlusMin) chips.push({ key: "beds_plus", label: `+${query.bedsPlusMin} beds below grade` });
  if (query.bathsMin) chips.push({ key: "baths", label: `${query.bathsMin}+ baths` });
  if (query.sqftMin) {
    chips.push({ key: "sqft", label: `${query.sqftMin.toLocaleString("en-CA")}+ sq ft` });
  }
  {
    const age = matchPropertyAgePreset(query.yearBuiltMin, query.yearBuiltMax);
    if (age) {
      chips.push({ key: "year", label: `Age: ${age.label}` });
    } else {
      if (query.yearBuiltMin) chips.push({ key: "yearMin", label: `Built ${query.yearBuiltMin}+` });
      if (query.yearBuiltMax) {
        chips.push({ key: "yearMax", label: `Built ${query.yearBuiltMax} or earlier` });
      }
    }
  }
  if (query.garagesMin) chips.push({ key: "garages", label: `${query.garagesMin}+ garage` });
  if (query.storiesMin) chips.push({ key: "floors", label: `${query.storiesMin}+ floors` });
  for (const { kind, label } of basementChips(query.basement)) {
    chips.push({ key: `basement:${kind}`, label });
  }
  if (query.semantic) chips.push({ key: "semantic", label: `Like: ${query.semantic}` });
  return chips;
}

/** Drop one chip’s criterion; polygon clear also drops school proximity. */
export function clearMapChip(query: ListingQuery, key: string): ListingQuery {
  if (key.startsWith("basement:")) {
    const rest = (query.basement ?? []).filter((kind) => kind !== key.slice("basement:".length));
    return { ...query, basement: rest.length ? rest : undefined };
  }
  if (key.startsWith("city:")) {
    const name = key.slice("city:".length);
    const rest = splitCities(query.city).filter((item) => item !== name);
    return { ...query, city: rest.length ? joinCities(rest) : undefined };
  }
  if (key.startsWith("postal:")) {
    const code = key.slice("postal:".length);
    const postalCodes = (query.postalCodes ?? []).filter((c) => c !== code);
    return { ...query, postalCodes: postalCodes.length ? postalCodes : undefined };
  }

  switch (key) {
    case "search":
      return { ...query, search: undefined };
    case "city":
      return { ...query, city: undefined };
    case "area":
      // Chosen cities are explicit picks: they stay when the region goes.
      return { ...query, area: undefined };
    case "transaction":
      return { ...query, transaction: "sale" };
    case "polygon":
      return {
        ...query,
        polygon: undefined,
        schoolLabel: undefined,
        schoolKm: undefined,
        schoolBoundary: undefined,
      };
    case "status":
      return { ...query, status: undefined };
    case "openHouse":
      return { ...query, openHouse: undefined, livestream: undefined };
    case "livestream":
      return { ...query, livestream: undefined, openHouse: undefined };
    case "type":
      return { ...query, type: undefined };
    case "price":
      return { ...query, priceMin: undefined, priceMax: undefined };
    case "beds":
      return { ...query, bedsMin: undefined };
    case "beds_plus":
      return { ...query, bedsPlusMin: undefined };
    case "baths":
      return { ...query, bathsMin: undefined };
    case "sqft":
      return { ...query, sqftMin: undefined, sqftMax: undefined };
    case "year":
      return { ...query, yearBuiltMin: undefined, yearBuiltMax: undefined };
    case "yearMin":
      return { ...query, yearBuiltMin: undefined };
    case "yearMax":
      return { ...query, yearBuiltMax: undefined };
    case "garages":
      return { ...query, garagesMin: undefined };
    case "floors":
      return { ...query, storiesMin: undefined };
    case "basement":
      return { ...query, basement: undefined };
    case "semantic":
      return { ...query, semantic: undefined };
    default:
      return query;
  }
}

/** Strip listing facets but keep the drawn / school area. */
export function clearListingFilters(query: ListingQuery): ListingQuery {
  return {
    polygon: query.polygon,
    schoolLabel: query.schoolLabel,
    schoolKm: query.schoolKm,
    schoolBoundary: query.schoolBoundary,
    transaction: query.transaction ?? "sale",
  };
}
