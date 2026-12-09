/**
 * Helpers for placing a precon project on the map from Studio.
 *
 * Projects are usually described by an intersection ("Langford Blvd &
 * Crossland Blvd") that the geocoder can't resolve as-is, so we try a few
 * progressively looser queries: the full address, each street on its own,
 * then the city.
 */

import { geocodePlace } from "@/lib/api/geo";
import { extractPostalFromText, formatPostal } from "@/lib/utils/postal";

/** City from the meta field, else from a "Name, City" title. */
export function preconCity(city: string | undefined, title: string): string {
  const fromMeta = (city ?? "").trim();
  if (fromMeta) return fromMeta;
  const parts = title.split(",");
  return parts.length > 1 ? parts[parts.length - 1].trim() : "";
}

/**
 * Postal / FSA for the Community tab (sale, rent, assignment, precon).
 * Prefers the listing/form value; otherwise geocodes the address/city and
 * reads the code from Nominatim so census insights are per-location.
 */
export async function resolveListingPostal(args: {
  postalCode?: string | null;
  address?: string | null;
  city?: string | null;
}): Promise<string | null> {
  const fromForm = extractPostalFromText(args.postalCode ?? "");
  if (fromForm) return formatPostal(fromForm);

  for (const query of geocodeCandidates(args.address ?? "", args.city ?? "")) {
    try {
      const hits = await geocodePlace(query);
      for (const hit of hits) {
        const code = extractPostalFromText(hit.label);
        if (code) return formatPostal(code);
      }
    } catch {
      // Try the next candidate; the page works without a postal.
    }
  }
  return null;
}

/** @deprecated Use `resolveListingPostal`. */
export const resolvePreconPostal = resolveListingPostal;

export function geocodeCandidates(address: string, city: string): string[] {
  const where = [city.trim(), "Ontario"].filter(Boolean).join(", ");
  const clean = address.trim().replace(/[,\s]+$/, "");
  const out: string[] = [];
  if (clean) {
    out.push(`${clean}, ${where}`);
    const streets = clean
      .split(/\s*(?:&|\band\b|\bat\b|@|\/)\s*/i)
      .map((s) => s.trim())
      .filter(Boolean);
    if (streets.length > 1) for (const street of streets) out.push(`${street}, ${where}`);
  }
  if (city.trim()) out.push(where);
  return [...new Set(out)];
}

/**
 * Rough box around Ontario. Coordinates outside it are almost always a typo,
 * swapped lat/lng, or a placeholder, and keep the project off the map.
 */
export function isInOntarioArea(latitude: number, longitude: number): boolean {
  return latitude >= 41.5 && latitude <= 57 && longitude >= -95.5 && longitude <= -74;
}
