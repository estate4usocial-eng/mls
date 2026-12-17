/**
 * School attendance (catchment) areas, as published by the school boards.
 *
 * mls-v2 bundles every board catchment layer that is free to use and links
 * each area to its Ministry school id:
 *   GET /api/mls/schools/<id>/boundary/  → one school's catchment
 *   GET /api/mls/schools/zoned/?lat&lon  → schools whose catchment holds a point,
 *                                          plus per-board coverage
 *   GET /api/mls/schools/map/?bbox       → school pins in a viewport
 *   GET /api/mls/schools/catchments/?bbox → catchment polygons in a viewport
 *   GET /api/mls/schools/<id>/           → one school with address, grades, coverage
 *
 * Assigned schools only ever come from an official catchment. Where a board has
 * no official data its coverage is "unavailable"; the nearest school is never
 * shown as the assigned one. (A radius circle is still used for "homes near
 * this school", which is proximity, not assignment.)
 */

import { ApiError, apiFetch, type RequestOptions } from "@/lib/api/client";
import type { LatLngPoint } from "@/lib/map/polygon";

const MLS = "/api/mls";

export type SchoolBoundaryHit = {
  /** Simplified outer ring for the map and the listing search `poly`. */
  ring: LatLngPoint[];
  schoolId: string | null;
  schoolName: string;
  board: string;
  level: string;
  program: string;
  source: string;
};

export type ZonedSchool = {
  schoolId: string | null;
  name: string;
  board: string;
  level: string;
  program: string;
  grades: string;
  source: string;
};

/**
 * Per board, per level, at a point:
 * - assigned: an official catchment of the board holds the point
 * - not_found: the board publishes catchments but none holds the point
 * - unavailable: the board has no official catchment data
 * - restricted: published, but the licence does not allow use
 * - not_applicable: the board runs no schools at that level
 */
export type CatchmentStatus = "assigned" | "not_found" | "unavailable" | "restricted" | "not_applicable";

export type BoardCoverage = {
  board: string;
  boardNumber: string;
  /** "English Public", "French Catholic"… */
  system: string;
  note: string;
  elementary: CatchmentStatus;
  secondary: CatchmentStatus;
};

export type SchoolCoverage = {
  /** "board_boundary" when board territories are loaded; otherwise inferred from nearby boards' schools. */
  territorySource: string;
  levels: { elementary: CatchmentStatus; secondary: CatchmentStatus };
  boards: BoardCoverage[];
};

export type ZonedSchools = {
  /** False when no board catchment map covers this point. */
  covered: boolean;
  note: string;
  schools: ZonedSchool[];
  /** Null from older backends. */
  coverage: SchoolCoverage | null;
};

type RawArea = {
  school_id?: string | null;
  name?: string;
  board?: string;
  level?: string;
  program?: string;
  grades?: string;
  source?: string;
  ring?: Array<{ lat?: number; lng?: number }>;
};

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function mapRing(raw: RawArea["ring"]): LatLngPoint[] {
  const ring: LatLngPoint[] = [];
  for (const point of raw ?? []) {
    const lat = Number(point?.lat);
    const lng = Number(point?.lng);
    if (Number.isFinite(lat) && Number.isFinite(lng)) ring.push({ lat, lng });
  }
  return ring;
}

/** Ministry school ids are digits; place-only search hits have none. */
export function isMinistrySchoolId(id: string | null | undefined): id is string {
  return Boolean(id && /^\d{3,10}$/.test(id.trim()));
}

/** The board catchment for a Ministry school, or null when none is published. */
export async function fetchSchoolBoundary(
  schoolId: string,
  options: RequestOptions & { program?: string } = {},
): Promise<SchoolBoundaryHit | null> {
  if (!isMinistrySchoolId(schoolId)) return null;
  const { program, ...rest } = options;
  try {
    const data = await apiFetch<{ boundary?: RawArea }>(
      `${MLS}/schools/${encodeURIComponent(schoolId.trim())}/boundary/`,
      { revalidate: 86_400, ...rest, params: { program: program || undefined } },
    );
    const area = data.boundary;
    const ring = mapRing(area?.ring);
    if (!area || ring.length < 3) return null;
    return {
      ring,
      schoolId: text(area.school_id) || null,
      schoolName: text(area.name),
      board: text(area.board),
      level: text(area.level),
      program: text(area.program),
      source: text(area.source) || text(area.board),
    };
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

/** Schools whose published catchment contains this point. */
const STATUSES: readonly CatchmentStatus[] = [
  "assigned",
  "not_found",
  "unavailable",
  "restricted",
  "not_applicable",
];

function status(value: unknown): CatchmentStatus {
  return STATUSES.includes(value as CatchmentStatus) ? (value as CatchmentStatus) : "unavailable";
}

type RawCoverage = {
  territory_source?: string;
  levels?: { elementary?: string; secondary?: string };
  boards?: Array<{
    board?: string;
    board_number?: string;
    system?: string;
    note?: string;
    elementary?: string;
    secondary?: string;
  }>;
};

export function mapCoverage(raw: RawCoverage | null | undefined): SchoolCoverage | null {
  if (!raw || typeof raw !== "object") return null;
  return {
    territorySource: text(raw.territory_source),
    levels: { elementary: status(raw.levels?.elementary), secondary: status(raw.levels?.secondary) },
    boards: (raw.boards ?? [])
      .map((row) => ({
        board: text(row.board),
        boardNumber: text(row.board_number),
        system: text(row.system),
        note: text(row.note),
        elementary: status(row.elementary),
        secondary: status(row.secondary),
      }))
      .filter((row) => row.board),
  };
}

export async function getZonedSchools(
  lat: number,
  lon: number,
  options: RequestOptions = {},
): Promise<ZonedSchools> {
  const data = await apiFetch<{
    covered?: boolean;
    note?: string;
    schools?: RawArea[];
    coverage?: RawCoverage;
  }>(
    `${MLS}/schools/zoned/`,
    { revalidate: 86_400, ...options, params: { lat, lon } },
  );
  const schools = (data.schools ?? [])
    .map((row) => ({
      schoolId: text(row.school_id) || null,
      name: text(row.name),
      board: text(row.board),
      level: text(row.level),
      program: text(row.program),
      grades: text(row.grades),
      source: text(row.source),
    }))
    .filter((row) => row.name);
  return {
    covered: Boolean(data.covered) && schools.length > 0,
    note: text(data.note),
    schools,
    coverage: mapCoverage(data.coverage),
  };
}

// --------------------------------------------------------------------------
// Map layer: pins, catchment polygons and details
// --------------------------------------------------------------------------

export type MapBounds = { south: number; west: number; north: number; east: number };

/** Board catchment availability for a school's level (board-wide). */
export type BoardCatchmentCoverage = "available" | "unavailable" | "restricted" | "not_applicable";

function boardCoverage(value: unknown): BoardCatchmentCoverage {
  return value === "available" || value === "restricted" || value === "not_applicable"
    ? value
    : "unavailable";
}

export type SchoolPin = {
  id: string;
  name: string;
  board: string;
  kind: string;
  level: string;
  grades: string;
  address: string;
  latitude: number;
  longitude: number;
  hasBoundary: boolean;
  catchmentCoverage: BoardCatchmentCoverage;
};

type RawPin = {
  id?: string;
  name?: string;
  board?: string;
  kind?: string;
  level?: string;
  grades?: string;
  address?: string;
  latitude?: number | null;
  longitude?: number | null;
  has_boundary?: boolean;
  catchment_coverage?: string;
};

function bboxParam(bounds: MapBounds): string {
  return [bounds.south, bounds.west, bounds.north, bounds.east].map((n) => n.toFixed(4)).join(",");
}

/** Ministry school pins in view; `tooLarge` means zoom in first. */
export async function getSchoolsInBounds(
  bounds: MapBounds,
  options: RequestOptions & { level?: "elementary" | "secondary" } = {},
): Promise<{ tooLarge: boolean; truncated: boolean; schools: SchoolPin[] }> {
  const { level, ...rest } = options;
  const data = await apiFetch<{ too_large?: boolean; truncated?: boolean; schools?: RawPin[] }>(
    `${MLS}/schools/map/`,
    { revalidate: 3_600, ...rest, params: { bbox: bboxParam(bounds), level: level || undefined } },
  );
  const schools: SchoolPin[] = [];
  for (const row of data.schools ?? []) {
    const latitude = row.latitude;
    const longitude = row.longitude;
    const id = text(row.id);
    if (
      !id ||
      typeof latitude !== "number" ||
      typeof longitude !== "number" ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude)
    ) {
      continue;
    }
    schools.push({
      id,
      name: text(row.name),
      board: text(row.board),
      kind: text(row.kind),
      level: text(row.level),
      grades: text(row.grades),
      address: text(row.address),
      latitude,
      longitude,
      hasBoundary: row.has_boundary === true,
      catchmentCoverage: boardCoverage(row.catchment_coverage),
    });
  }
  return { tooLarge: data.too_large === true, truncated: data.truncated === true, schools };
}

export type CatchmentDataset = {
  key: string;
  label: string;
  sourceUrl: string;
  /** When the board last changed the data, if its server says. ISO date. */
  sourceUpdated: string | null;
  loaded: string | null;
  verification: string;
};

export type CatchmentArea = {
  id: string;
  schoolId: string | null;
  name: string;
  board: string;
  level: string;
  program: string;
  grades: string;
  schoolYear: string;
  source: string;
  dataset: CatchmentDataset | null;
  /** One simplified outer ring per polygon part. */
  rings: LatLngPoint[][];
};

type RawDataset = {
  key?: string;
  label?: string;
  source_url?: string;
  source_updated?: string | null;
  loaded?: string | null;
  verification?: string;
};

type RawCatchment = RawArea & {
  catchment_id?: number | string | null;
  school_year?: string;
  dataset?: RawDataset;
  rings?: Array<RawArea["ring"]>;
};

function mapDataset(raw: RawDataset | undefined): CatchmentDataset | null {
  if (!raw || !text(raw.key)) return null;
  return {
    key: text(raw.key),
    label: text(raw.label),
    sourceUrl: text(raw.source_url),
    sourceUpdated: text(raw.source_updated) || null,
    loaded: text(raw.loaded) || null,
    verification: text(raw.verification),
  };
}

/** Official catchments overlapping the view; `tooLarge` means zoom in first. */
export async function getCatchmentsInBounds(
  bounds: MapBounds,
  options: RequestOptions & { level?: "elementary" | "secondary" } = {},
): Promise<{ tooLarge: boolean; note: string; catchments: CatchmentArea[] }> {
  const { level, ...rest } = options;
  const data = await apiFetch<{ too_large?: boolean; note?: string; catchments?: RawCatchment[] }>(
    `${MLS}/schools/catchments/`,
    { revalidate: 3_600, ...rest, params: { bbox: bboxParam(bounds), level: level || undefined } },
  );
  const catchments: CatchmentArea[] = [];
  for (const row of data.catchments ?? []) {
    const rings = (row.rings ?? []).map((ring) => mapRing(ring)).filter((ring) => ring.length >= 3);
    const id = row.catchment_id === null || row.catchment_id === undefined ? "" : String(row.catchment_id);
    if (!id || rings.length === 0) continue;
    catchments.push({
      id,
      schoolId: text(row.school_id) || null,
      name: text(row.name),
      board: text(row.board),
      level: text(row.level),
      program: text(row.program),
      grades: text(row.grades),
      schoolYear: text(row.school_year),
      source: text(row.source),
      dataset: mapDataset(row.dataset),
      rings,
    });
  }
  return { tooLarge: data.too_large === true, note: text(data.note), catchments };
}

export type SchoolDetail = {
  id: string;
  name: string;
  board: string;
  kind: string;
  level: string;
  language: string;
  grades: string;
  address: string;
  phone: string;
  website: string | null;
  eqaoPercent: number | null;
  eqaoLabel: string;
  latitude: number | null;
  longitude: number | null;
  catchmentCoverage: BoardCatchmentCoverage;
  coverageNote: string;
  catchments: Array<{
    id: string;
    level: string;
    program: string;
    grades: string;
    schoolYear: string;
    source: string;
    dataset: CatchmentDataset | null;
  }>;
  note: string;
};

type RawDetail = {
  school?: {
    id?: string;
    name?: string;
    board?: string;
    kind?: string;
    level?: string;
    language?: string;
    grades?: string;
    address?: string;
    phone?: string;
    website?: string;
    eqao_percent?: number | null;
    eqao_label?: string;
    latitude?: number | null;
    longitude?: number | null;
  };
  catchments?: RawCatchment[];
  catchment_coverage?: string;
  coverage_note?: string;
  note?: string;
};

/** One Ministry school with its official catchments and board coverage; null when unknown. */
export async function getSchoolDetail(
  schoolId: string,
  options: RequestOptions = {},
): Promise<SchoolDetail | null> {
  if (!isMinistrySchoolId(schoolId)) return null;
  let data: RawDetail;
  try {
    data = await apiFetch<RawDetail>(`${MLS}/schools/${encodeURIComponent(schoolId.trim())}/`, {
      revalidate: 3_600,
      ...options,
    });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
  const school = data.school;
  if (!school || !text(school.name)) return null;
  const latitude = typeof school.latitude === "number" ? school.latitude : null;
  const longitude = typeof school.longitude === "number" ? school.longitude : null;
  return {
    id: text(school.id) || schoolId,
    name: text(school.name),
    board: text(school.board),
    kind: text(school.kind),
    level: text(school.level),
    language: text(school.language),
    grades: text(school.grades),
    address: text(school.address),
    phone: text(school.phone),
    website: text(school.website) || null,
    eqaoPercent: typeof school.eqao_percent === "number" ? school.eqao_percent : null,
    eqaoLabel: text(school.eqao_label),
    latitude,
    longitude,
    catchmentCoverage: boardCoverage(data.catchment_coverage),
    coverageNote: text(data.coverage_note),
    catchments: (data.catchments ?? []).map((row) => ({
      id: row.catchment_id === null || row.catchment_id === undefined ? "" : String(row.catchment_id),
      level: text(row.level),
      program: text(row.program),
      grades: text(row.grades),
      schoolYear: text(row.school_year),
      source: text(row.source),
      dataset: mapDataset(row.dataset),
    })),
    note: text(data.note),
  };
}
