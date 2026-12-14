/**
 * School attendance (catchment) areas, as published by the school boards.
 *
 * mls-v2 bundles every board catchment layer that is free to use and links
 * each area to its Ministry school id:
 *   GET /api/mls/schools/<id>/boundary/  → one school's catchment
 *   GET /api/mls/schools/zoned/?lat&lon  → schools whose catchment holds a point
 * Boards that publish no map are absent; callers fall back to a radius circle.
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

export type ZonedSchools = {
  /** False when no board catchment map covers this point. */
  covered: boolean;
  note: string;
  schools: ZonedSchool[];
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
export async function getZonedSchools(
  lat: number,
  lon: number,
  options: RequestOptions = {},
): Promise<ZonedSchools> {
  const data = await apiFetch<{ covered?: boolean; note?: string; schools?: RawArea[] }>(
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
  return { covered: Boolean(data.covered) && schools.length > 0, note: text(data.note), schools };
}
