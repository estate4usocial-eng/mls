import { ownershipLabel } from "@/lib/search/listingFilterOptions";
import { homeTypeLabel, propertyTypeName } from "@/lib/search/homeTypeValue";

export interface FilterChoice {
  value: string;
  label: string;
  count?: number;
}

/**
 * Home types to offer: those with listings (`counts`), in the usual order,
 * then any type the database has that the order does not know. Picked types
 * always stay so they can be unpicked. Without counts, the whole `order`.
 */
export function homeTypeChoices(
  order: readonly string[],
  counts: Partial<Record<string, number>> | null,
  selected: readonly string[],
): FilterChoice[] {
  const values = Array.from(new Set([...order, ...Object.keys(counts ?? {}), ...selected]));
  return values
    .filter((value) => !counts || (counts[value] ?? 0) > 0 || selected.includes(value))
    .map((value) => ({ value, label: homeTypeLabel(value), count: counts?.[value] }));
}

/**
 * MLS property types, exactly as the database has them (`types`, most homes
 * first). Picked ones always stay so they can be unpicked. Null while the
 * types load: `fallback` groups then.
 */
export function propertyTypeChoices(
  types: readonly { value: string; label: string; count: number }[] | null,
  fallback: readonly string[],
  selected: readonly string[],
): FilterChoice[] {
  const choices: FilterChoice[] = types
    ? types
        .filter((type) => type.count > 0 || selected.includes(type.value))
        .map((type) => ({ value: type.value, label: propertyTypeName(type.label), count: type.count }))
    : fallback.map((value) => ({ value, label: homeTypeLabel(value) }));
  const offered = new Set(choices.map((choice) => choice.value));
  // An older link's group ("condo") is wider than any one type: say so, or
  // "Detached" would be listed twice.
  const missing = selected
    .filter((value) => !offered.has(value))
    .map((value) => ({ value, label: value.includes(".") ? homeTypeLabel(value) : `${homeTypeLabel(value)} (all)` }));
  return [...missing, ...choices];
}

/** Ownership values from the listings; `fallback` when there are no counts. */
export function ownershipChoices(
  facets: readonly { value: string; count: number }[] | null,
  fallback: readonly string[],
  selected: string,
): FilterChoice[] {
  const choices: FilterChoice[] = facets?.length
    ? facets.filter((item) => item.count > 0).map((item) => ({ ...item, label: ownershipLabel(item.value) }))
    : fallback.map((value) => ({ value, label: ownershipLabel(value) }));
  if (selected && !choices.some((choice) => choice.value.toLowerCase() === selected.toLowerCase())) {
    choices.push({ value: selected, label: ownershipLabel(selected) });
  }
  return choices;
}
