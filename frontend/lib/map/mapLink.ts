/** Map search URL parameter naming a pin to open on arrival, e.g. `precon-7`. */
export const MAP_FOCUS_PARAM = "focus";

/** Zoom close enough to pick out one listing among its neighbours. */
const LISTING_ZOOM = 15;

export type MapTransaction = "sale" | "rent" | "sold" | "precon" | "assignment";

/**
 * `/map-search` for one listing's kind (`transaction`), centred on its pin
 * with its preview card open. `focusId` is the pin's id on the map: the MLS
 * listing key, `precon-<id>` or `assignment-<id>`. Null without a pin.
 */
export function listingMapHref(listing: {
  focusId: string;
  transaction: MapTransaction;
  latitude: number | null;
  longitude: number | null;
}): string | null {
  const { latitude, longitude } = listing;
  if (latitude === null || longitude === null || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (latitude === 0 && longitude === 0) return null;
  const params = new URLSearchParams({
    transaction_type: listing.transaction,
    lat: latitude.toFixed(6),
    lng: longitude.toFixed(6),
    z: String(LISTING_ZOOM),
    [MAP_FOCUS_PARAM]: listing.focusId,
  });
  return `/map-search?${params.toString()}`;
}

/** Pre-construction project on map search. */
export function preconMapHref(project: { id: number; latitude: number | null; longitude: number | null }): string | null {
  return listingMapHref({ ...project, focusId: `precon-${project.id}`, transaction: "precon" });
}

/** Assignment on map search. */
export function assignmentMapHref(listing: { id: number; latitude: number | null; longitude: number | null }): string | null {
  return listingMapHref({ ...listing, focusId: `assignment-${listing.id}`, transaction: "assignment" });
}

/** The pin id from `?focus=`, only in the shapes map search uses. */
export function mapFocusId(params: URLSearchParams): string | null {
  const value = params.get(MAP_FOCUS_PARAM)?.trim() ?? "";
  return /^[A-Za-z0-9_-]{1,80}$/.test(value) ? value : null;
}
