/**
 * Board attendance / catchment polygons from public ArcGIS school-locator
 * services. Ministry school files only have pins — these layers are the real
 * (approximate) boundaries boards publish for locators.
 *
 * Coverage starts with York Catholic (YCDSB), which exposes queryable
 * elementary + secondary catchment polygons. When no layer matches, callers
 * should fall back to `schoolSearchArea` (radius circle).
 */

import { downsampleRing, type LatLngPoint } from "@/lib/map/polygon";

export type SchoolBoundaryHit = {
  ring: LatLngPoint[];
  schoolName: string;
  source: string;
  /** Ministry MIDENT when the board layer provides it. */
  mident: string | null;
};

type BoundaryLayer = {
  id: string;
  label: string;
  /** ArcGIS MapServer / FeatureServer layer query endpoint (no trailing query). */
  queryUrl: string;
  /** Prefer these boards when the Ministry hit names one. */
  boardHints: RegExp;
};

const YCDSB_BASE =
  "https://locator.ycdsb.ca/appserver/rest/services/SchoolLocator/School_Locator_Map_2027/MapServer";

/** Public catchment layers we can query without an API key. */
const BOUNDARY_LAYERS: BoundaryLayer[] = [
  {
    id: "ycdsb-elem",
    label: "York Catholic (elementary)",
    queryUrl: `${YCDSB_BASE}/1/query`,
    boardHints: /york\s*catholic|ycdsb/i,
  },
  {
    id: "ycdsb-sec",
    label: "York Catholic (secondary)",
    queryUrl: `${YCDSB_BASE}/5/query`,
    boardHints: /york\s*catholic|ycdsb/i,
  },
  {
    id: "ycdsb-sec-dual",
    label: "York Catholic (secondary dual)",
    queryUrl: `${YCDSB_BASE}/6/query`,
    boardHints: /york\s*catholic|ycdsb/i,
  },
];

const MAX_RING_POINTS = 48;

function normalizeName(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function nameScore(query: string, candidate: string): number {
  const q = normalizeName(query);
  const c = normalizeName(candidate);
  if (!q || !c) return 0;
  if (q === c) return 1;
  if (c.includes(q) || q.includes(c)) return 0.9;
  const qTokens = new Set(q.split(" ").filter((t) => t.length > 1));
  const cTokens = c.split(" ").filter((t) => t.length > 1);
  if (qTokens.size === 0 || cTokens.length === 0) return 0;
  let hit = 0;
  for (const token of cTokens) if (qTokens.has(token)) hit += 1;
  return hit / Math.max(qTokens.size, cTokens.length);
}

function propString(properties: Record<string, unknown> | null | undefined, keys: string[]): string {
  if (!properties) return "";
  for (const key of keys) {
    const direct = properties[key];
    if (typeof direct === "string" && direct.trim()) return direct.trim();
    if (typeof direct === "number" && Number.isFinite(direct)) return String(direct);
  }
  for (const [key, value] of Object.entries(properties)) {
    if (!/(^|\.)SCHNAME$/i.test(key) && !/SCHOOL_?NAME/i.test(key) && key !== "AREA_NAME") {
      continue;
    }
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

function propMident(properties: Record<string, unknown> | null | undefined): string | null {
  if (!properties) return null;
  for (const [key, value] of Object.entries(properties)) {
    if (!/MIDENT/i.test(key)) continue;
    if (typeof value === "number" && Number.isFinite(value)) return String(Math.trunc(value));
    if (typeof value === "string" && /^\d+$/.test(value.trim())) return value.trim();
  }
  return null;
}

/** Pick the outer ring from Polygon / MultiPolygon GeoJSON (lng,lat → lat,lng). */
function ringFromGeometry(geometry: {
  type?: string;
  coordinates?: unknown;
} | null): LatLngPoint[] {
  if (!geometry?.coordinates) return [];
  let ringCoords: unknown = null;
  if (geometry.type === "Polygon") {
    ringCoords = Array.isArray(geometry.coordinates) ? geometry.coordinates[0] : null;
  } else if (geometry.type === "MultiPolygon") {
    const polys = geometry.coordinates as unknown[];
    let best: unknown = null;
    let bestLen = 0;
    for (const poly of polys) {
      const outer = Array.isArray(poly) ? poly[0] : null;
      const len = Array.isArray(outer) ? outer.length : 0;
      if (len > bestLen) {
        best = outer;
        bestLen = len;
      }
    }
    ringCoords = best;
  }
  if (!Array.isArray(ringCoords)) return [];
  const points: LatLngPoint[] = [];
  for (const pair of ringCoords) {
    if (!Array.isArray(pair) || pair.length < 2) continue;
    const lng = Number(pair[0]);
    const lat = Number(pair[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    points.push({ lat, lng });
  }
  return downsampleRing(points, MAX_RING_POINTS);
}

type GeoJsonFeature = {
  type?: string;
  geometry?: { type?: string; coordinates?: unknown } | null;
  properties?: Record<string, unknown> | null;
};

async function queryLayer(
  layer: BoundaryLayer,
  params: Record<string, string>,
  timeoutMs = 8_000,
): Promise<SchoolBoundaryHit | null> {
  const search = new URLSearchParams({
    returnGeometry: "true",
    outSR: "4326",
    f: "geojson",
    resultRecordCount: "5",
    outFields: "*",
    ...params,
  });
  try {
    const response = await fetch(`${layer.queryUrl}?${search}`, {
      headers: { Accept: "application/json,application/geo+json" },
      signal: AbortSignal.timeout(timeoutMs),
      next: { revalidate: 86_400 },
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { features?: GeoJsonFeature[] };
    const features = Array.isArray(body.features) ? body.features : [];
    let best: SchoolBoundaryHit | null = null;
    let bestScore = 0;
    for (const feature of features) {
      const ring = ringFromGeometry(feature.geometry ?? null);
      if (ring.length < 3) continue;
      const schoolName = propString(feature.properties, [
        "SCHNAME",
        "ARCGISADMIN.Schools.SCHNAME",
        "AREA_NAME",
      ]);
      const hit: SchoolBoundaryHit = {
        ring,
        schoolName: schoolName || layer.label,
        source: layer.label,
        mident: propMident(feature.properties),
      };
      const score = schoolName ? 1 : 0.5;
      if (score >= bestScore) {
        best = hit;
        bestScore = score;
      }
    }
    return best;
  } catch {
    return null;
  }
}

function escapeSqlLiteral(value: string): string {
  return value.replace(/'/g, "''");
}

function layersForBoard(board: string): BoundaryLayer[] {
  const matching = BOUNDARY_LAYERS.filter((layer) => layer.boardHints.test(board));
  return matching.length > 0 ? matching : BOUNDARY_LAYERS;
}

/**
 * Resolve a board catchment polygon for a school pin / Ministry id / name.
 * Tries spatial hit first (most reliable), then name match on the same layers.
 */
export async function fetchSchoolBoundary(input: {
  name: string;
  latitude: number;
  longitude: number;
  board?: string;
  /** Ministry school id / MIDENT when known. */
  ministryId?: string;
}): Promise<SchoolBoundaryHit | null> {
  const layers = layersForBoard(input.board ?? "");
  const geometry = JSON.stringify({ x: input.longitude, y: input.latitude });

  // 1) Point-in-polygon against board catchments at the school pin.
  for (const layer of layers) {
    const spatial = await queryLayer(layer, {
      geometry,
      geometryType: "esriGeometryPoint",
      inSR: "4326",
      spatialRel: "esriSpatialRelIntersects",
    });
    if (!spatial) continue;
    const score = nameScore(input.name, spatial.schoolName);
    if (score >= 0.4) return spatial;
    // Pin sits in a catchment for this board even if names differ slightly.
    if (layer.boardHints.test(input.board ?? "") && score >= 0.2) return spatial;
  }

  // 2) Ministry MIDENT exact match when the layer exposes it.
  const mident = input.ministryId?.replace(/\D/g, "");
  if (mident) {
    for (const layer of layers) {
      const byId = await queryLayer(layer, {
        where: `ARCGISADMIN.Schools.MIDENT=${mident}`,
      });
      if (byId) return byId;
    }
  }

  // 3) Name LIKE against SCHNAME (board locator spelling).
  const token =
    normalizeName(input.name)
      .split(" ")
      .filter((part) => part.length > 2 && !/^(school|public|catholic|secondary|elementary|the|and)$/.test(part))
      .slice(0, 3)
      .join("%") || normalizeName(input.name);
  if (token.length >= 3) {
    const like = escapeSqlLiteral(token.toUpperCase());
    let best: SchoolBoundaryHit | null = null;
    let bestScore = 0;
    for (const layer of layers) {
      const named = await queryLayer(layer, {
        where: `UPPER(ARCGISADMIN.Schools.SCHNAME) LIKE '%${like}%'`,
      });
      if (!named) continue;
      const score = nameScore(input.name, named.schoolName);
      if (score > bestScore) {
        best = named;
        bestScore = score;
      }
    }
    if (best && bestScore >= 0.5) return best;
  }

  return null;
}
