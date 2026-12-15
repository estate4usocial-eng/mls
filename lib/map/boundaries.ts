import { boundarySlug } from "@/lib/constants/areas";

/**
 * Community outlines, built from OpenStreetMap by scripts/build-boundaries.py
 * into public/boundaries/<slug>.json. Towns that are not municipalities of
 * their own (Bolton, Ancaster, …) have no file; those resolve to null.
 */
export interface BoundaryFeature {
  type: "Feature";
  properties: { name: string };
  geometry: { type: "Polygon" | "MultiPolygon"; coordinates: unknown };
}

const cache = new Map<string, Promise<BoundaryFeature | null>>();

export function loadBoundary(city: string): Promise<BoundaryFeature | null> {
  const slug = boundarySlug(city);
  if (!slug) return Promise.resolve(null);
  let pending = cache.get(slug);
  if (!pending) {
    pending = fetch(`/boundaries/${slug}.json`)
      .then(async (response) => {
        if (!response.ok) return null;
        const data = (await response.json()) as { name?: string; geometry?: BoundaryFeature["geometry"] };
        if (!data.geometry) return null;
        return { type: "Feature", properties: { name: data.name ?? city }, geometry: data.geometry } as BoundaryFeature;
      })
      .catch(() => {
        cache.delete(slug); // a network blip may succeed next time
        return null;
      });
    cache.set(slug, pending);
  }
  return pending;
}

/** Outlines for several communities; the ones without a file are left out. */
export async function loadBoundaries(cities: readonly string[]): Promise<BoundaryFeature[]> {
  const features = await Promise.all(cities.map(loadBoundary));
  return features.filter((feature): feature is BoundaryFeature => feature !== null);
}
