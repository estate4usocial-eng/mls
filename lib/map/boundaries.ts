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

type Ring = readonly (readonly number[])[];

/** The outline's polygons, each as its rings (outer first, then holes). */
function polygonsOf(geometry: BoundaryFeature["geometry"]): Ring[][] {
  const coords = geometry.coordinates as Ring[] | Ring[][];
  return geometry.type === "Polygon" ? [coords as Ring[]] : (coords as Ring[][]);
}

/** Even-odd test over all of a polygon's rings, so holes count as outside. */
function insidePolygon(lng: number, lat: number, rings: Ring[]): boolean {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}

const KM_PER_DEGREE = 111.32;

/** Shortest distance in km from the point to any edge of the outline. */
function kmToEdge(lng: number, lat: number, polygons: Ring[][]): number {
  const kx = KM_PER_DEGREE * Math.cos((lat * Math.PI) / 180);
  const ky = KM_PER_DEGREE;
  let best = Infinity;
  for (const rings of polygons) {
    for (const ring of rings) {
      for (let i = 1; i < ring.length; i++) {
        const ax = (ring[i - 1][0] - lng) * kx;
        const ay = (ring[i - 1][1] - lat) * ky;
        const bx = (ring[i][0] - lng) * kx;
        const by = (ring[i][1] - lat) * ky;
        const dx = bx - ax;
        const dy = by - ay;
        const lengthSq = dx * dx + dy * dy;
        const t = lengthSq ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lengthSq)) : 0;
        best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
      }
    }
  }
  return best;
}

/**
 * True when the point is inside the outline or within `toleranceKm` of it
 * (outlines are simplified, and homes on the line shouldn't drop off).
 */
export function isWithinBoundary(
  lat: number,
  lng: number,
  feature: BoundaryFeature,
  toleranceKm = 1,
): boolean {
  const polygons = polygonsOf(feature.geometry);
  if (polygons.some((rings) => insidePolygon(lng, lat, rings))) return true;
  return kmToEdge(lng, lat, polygons) <= toleranceKm;
}

/** Outlines keyed by lower-case city; cities without a file are left out. */
export async function loadBoundaryIndex(
  cities: readonly string[],
): Promise<Record<string, BoundaryFeature>> {
  const features = await Promise.all(cities.map(loadBoundary));
  const index: Record<string, BoundaryFeature> = {};
  cities.forEach((city, i) => {
    const feature = features[i];
    if (feature) index[city.toLowerCase()] = feature;
  });
  return index;
}
