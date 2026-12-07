/** Map search URL parameter naming a pin to open on arrival, e.g. `precon-7`. */
export const MAP_FOCUS_PARAM = "focus";

/** Zoom close enough to pick out one project among its neighbours. */
const PROJECT_ZOOM = 15;

/**
 * `/map-search` showing pre-construction projects, centred on this one with
 * its preview card open. Null when the project has no map pin.
 */
export function preconMapHref(project: { id: number; latitude: number | null; longitude: number | null }): string | null {
  const { latitude, longitude } = project;
  if (latitude === null || longitude === null || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  const params = new URLSearchParams({
    transaction_type: "precon",
    lat: latitude.toFixed(6),
    lng: longitude.toFixed(6),
    z: String(PROJECT_ZOOM),
    [MAP_FOCUS_PARAM]: `precon-${project.id}`,
  });
  return `/map-search?${params.toString()}`;
}

/** The pin id from `?focus=`, only in the shapes map search uses. */
export function mapFocusId(params: URLSearchParams): string | null {
  const value = params.get(MAP_FOCUS_PARAM)?.trim() ?? "";
  return /^[A-Za-z0-9_-]{1,80}$/.test(value) ? value : null;
}
