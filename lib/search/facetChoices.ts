import { ownershipLabel } from "@/lib/search/listingFilterOptions";
import { HOME_TYPE_TO_UI } from "@/lib/search/panelDraft";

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
    .map((value) => ({ value, label: HOME_TYPE_TO_UI[value] ?? value, count: counts?.[value] }));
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
