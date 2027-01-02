/**
 * Values of the `home_type` param. Two forms:
 * - a group: "detached", "condo" (saved searches, keyword pages, older links);
 * - a property type from the database: "<group>.<name>", "other.Modular Home".
 *   The backend sends these with the facets (mls/services/property_types.py),
 *   so a type the board adds needs no change here. The group says which extra
 *   filters apply; the name is matched exactly, so its case must be kept.
 */
import type { HomeTypeKey } from "@/lib/types/domain";

const GROUP_LABELS: Record<HomeTypeKey, string> = {
  detached: "Detached",
  semi: "Semi-Detached",
  townhouse: "Townhome",
  condo: "Condo",
  freehold_townhouse: "Freehold Townhome",
  condo_townhouse: "Condo Townhome",
  stacked_townhouse: "Stacked Townhome",
  multiplex: "Multiplex",
  land: "Land",
  commercial: "Commercial",
  other: "Other",
};

/** Board names that read badly as they are; everything else shows as sent. */
const TIDY_NAMES: Record<string, string> = {
  MobileTrailer: "Mobile/Trailer",
  "Sale Of Business": "Sale of Business",
  "Store W Apt/Office": "Store with Apt/Office",
};

export function isHomeTypeKey(value: string): value is HomeTypeKey {
  return Object.hasOwn(GROUP_LABELS, value);
}

/** The value as it is sent to the backend, or null when it is not a home type. */
export function parseHomeTypeValue(raw: string): string | null {
  const text = raw.trim();
  const dot = text.indexOf(".");
  const group = (dot < 0 ? text : text.slice(0, dot)).trim().toLowerCase();
  if (!isHomeTypeKey(group)) return null;
  if (dot < 0) return group;
  const name = text.slice(dot + 1).trim();
  return name && name.length <= 100 ? `${group}.${name}` : null;
}

/** Every home type in a param (repeated or comma separated), without repeats. */
export function parseHomeTypeValues(raw: string | readonly string[] | null | undefined): string[] {
  const entries = typeof raw === "string" ? [raw] : (raw ?? []);
  const values = entries.flatMap((entry) => entry.split(",")).map(parseHomeTypeValue);
  return Array.from(new Set(values.filter((value): value is string => value !== null)));
}

export function homeTypeGroup(value: string): HomeTypeKey | null {
  const group = value.split(".", 1)[0];
  return isHomeTypeKey(group) ? group : null;
}

/** The database's name for a type, tidied for display. */
export function propertyTypeName(name: string): string {
  return TIDY_NAMES[name] ?? name;
}

export function homeTypeLabel(value: string): string {
  const dot = value.indexOf(".");
  if (dot >= 0) return propertyTypeName(value.slice(dot + 1));
  return isHomeTypeKey(value) ? GROUP_LABELS[value] : value;
}
