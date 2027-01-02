import type { ZonedSchools } from "@/lib/api/schoolBoundaries";
import type { OfficialSchool } from "@/lib/api/schools";

const NEAR_KM = 5;
const MAX_NEAREST = 5;
/** A fifth of Ontario's schools falls between each (Ministry file, 2024–25). */
const PROVINCE_FIFTHS = [59, 68, 74, 81];

export interface SchoolScore {
  /** 1 to 5: which fifth of Ontario's schools the average falls in. */
  stars: number;
  /** Average published EQAO result, percent of students at the standard. */
  percent: number;
  schools: number;
  basis: "assigned" | "nearest";
}

type Nearby = Pick<OfficialSchool, "id" | "eqaoPercent" | "distanceKm">;
type Zoned = { covered: boolean; schools: Pick<ZonedSchools["schools"][number], "schoolId">[] };

/** The schools this home is assigned to, or the nearest when no catchment is published. */
export function schoolScore(nearby: Nearby[], zoned: Zoned | null): SchoolScore | null {
  const rated = nearby.filter((school) => school.eqaoPercent !== null);
  const assignedIds = new Set(zoned?.covered ? zoned.schools.map((school) => school.schoolId) : []);
  const assigned = rated.filter((school) => assignedIds.has(school.id));
  const used = assigned.length
    ? assigned
    : rated
        .filter((school) => school.distanceKm !== null && school.distanceKm <= NEAR_KM)
        .sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0))
        .slice(0, MAX_NEAREST);
  if (used.length === 0) return null;
  const percent = Math.round(used.reduce((sum, school) => sum + (school.eqaoPercent ?? 0), 0) / used.length);
  return {
    stars: 1 + PROVINCE_FIFTHS.filter((step) => percent >= step).length,
    percent,
    schools: used.length,
    basis: assigned.length ? "assigned" : "nearest",
  };
}
