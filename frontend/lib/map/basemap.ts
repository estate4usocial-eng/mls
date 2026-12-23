/**
 * Basemap tiles + pin palette for map search.
 *
 * Streets: OSM (no key). Satellite: Esri World Imagery (no key, fair-use).
 */

export type BasemapId = "streets" | "satellite";

export type PinColorMode = "status" | "price" | "dom";

export const MAP_BASEMAPS: Record<
  BasemapId,
  { label: string; url: string; attribution: string; maxZoom: number }
> = {
  streets: {
    label: "Streets",
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 19,
  },
  satellite: {
    label: "Satellite",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution:
      "Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community",
    maxZoom: 19,
  },
};

/** @deprecated Prefer MAP_BASEMAPS.streets.url */
export const MAP_TILE_URL = MAP_BASEMAPS.streets.url;

/** @deprecated Prefer MAP_BASEMAPS.streets.attribution */
export const MAP_TILE_ATTRIBUTION = MAP_BASEMAPS.streets.attribution;

/** Cluster bubble: brand navy (soft), so groups read apart from price tags. */
export const MAP_CLUSTER_ORANGE = "#2a4570";

/** Active listing tag: brand navy. (Name kept for existing imports.) */
export const MAP_PIN_TEAL = "#1b2e4b";

/** Sold / closed tag: muted so active homes stay dominant. */
export const MAP_PIN_SOLD = "#8b95a5";

/** Selected / hovered tag: brand gold. */
export const MAP_PIN_ACTIVE = "#c7a45a";

/** Price-mode ramp (low → high). */
export const MAP_PIN_PRICE_RAMP = ["#2a9d8f", "#e9c46a", "#f4a261", "#e76f51", "#9b2226"] as const;

/** Days-on-market ramp (fresh → stale). */
export const MAP_PIN_DOM_RAMP = ["#2a9d8f", "#8ab17d", "#e9c46a", "#f4a261", "#e76f51"] as const;

export const PIN_COLOR_MODE_LABELS: Record<PinColorMode, string> = {
  status: "Status",
  price: "Price",
  dom: "Days on market",
};
