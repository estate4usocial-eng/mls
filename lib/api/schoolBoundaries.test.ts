import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fetchSchoolBoundary,
  getCatchmentsInBounds,
  getSchoolDetail,
  getSchoolsInBounds,
  getZonedSchools,
  isMinistrySchoolId,
} from "./schoolBoundaries";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function stubFetch(status: number, body: unknown) {
  const fetchMock = vi.fn(async (..._args: unknown[]) => new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("isMinistrySchoolId", () => {
  it("accepts Ministry numbers and rejects place ids", () => {
    expect(isMinistrySchoolId("902344")).toBe(true);
    expect(isMinistrySchoolId("place:43.1,-79.2")).toBe(false);
    expect(isMinistrySchoolId("")).toBe(false);
  });
});

describe("fetchSchoolBoundary", () => {
  it("maps the backend catchment ring", async () => {
    const fetchMock = stubFetch(200, {
      boundary: {
        school_id: "123456",
        name: "Guardian Angels Catholic Elementary School",
        board: "Hamilton-Wentworth CDSB",
        level: "Elementary",
        program: "",
        source: "HWCDSB",
        ring: [
          { lat: 43.33, lng: -79.9 },
          { lat: 43.34, lng: -79.88 },
          { lat: 43.32, lng: -79.87 },
        ],
      },
    });
    const hit = await fetchSchoolBoundary("123456");
    expect(hit?.ring).toHaveLength(3);
    expect(hit?.schoolId).toBe("123456");
    expect(hit?.board).toBe("Hamilton-Wentworth CDSB");
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("/api/mls/schools/123456/boundary/");
  });

  it("returns null when the board publishes no catchment", async () => {
    stubFetch(404, { error: "No published attendance boundary for this school." });
    await expect(fetchSchoolBoundary("123456")).resolves.toBeNull();
  });

  it("never calls the API for place-only hits", async () => {
    const fetchMock = stubFetch(200, {});
    await expect(fetchSchoolBoundary("place:43.1,-79.2")).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("getZonedSchools", () => {
  it("is uncovered when no catchment holds the point", async () => {
    stubFetch(200, { covered: false, note: "n", schools: [] });
    const zoned = await getZonedSchools(43.7, -79.4);
    expect(zoned.covered).toBe(false);
    expect(zoned.schools).toEqual([]);
  });

  it("maps assigned schools", async () => {
    stubFetch(200, {
      covered: true,
      note: "Confirm with the board.",
      schools: [{ school_id: "1", name: "A School", board: "B", level: "Elementary", program: "French Immersion" }],
    });
    const zoned = await getZonedSchools(43.7, -79.4);
    expect(zoned.covered).toBe(true);
    expect(zoned.schools[0]).toMatchObject({ schoolId: "1", program: "French Immersion" });
  });
});

describe("zoned coverage", () => {
  it("maps per-board coverage and keeps unknown statuses unavailable", async () => {
    stubFetch(200, {
      covered: false,
      note: "",
      schools: [],
      coverage: {
        territory_source: "board_boundary",
        levels: { elementary: "unavailable", secondary: "weird" },
        boards: [{ board: "Toronto DSB", system: "English Public", note: "No data", elementary: "unavailable", secondary: "restricted" }],
      },
    });
    const zoned = await getZonedSchools(43.7, -79.4);
    expect(zoned.coverage?.levels).toEqual({ elementary: "unavailable", secondary: "unavailable" });
    expect(zoned.coverage?.boards[0]).toMatchObject({ board: "Toronto DSB", secondary: "restricted" });
  });

  it("is null for older backends", async () => {
    stubFetch(200, { covered: false, schools: [] });
    expect((await getZonedSchools(43.7, -79.4)).coverage).toBeNull();
  });
});

describe("map layer", () => {
  const bounds = { south: 43.6, west: -79.5, north: 43.7, east: -79.3 };

  it("maps school pins and sends the bbox", async () => {
    const fetchMock = stubFetch(200, {
      too_large: false,
      schools: [
        { id: "1", name: "A", board: "B", level: "Elementary", latitude: 43.65, longitude: -79.4, has_boundary: true, catchment_coverage: "available" },
        { id: "2", name: "No coords", latitude: null, longitude: null },
      ],
    });
    const result = await getSchoolsInBounds(bounds, { level: "elementary" });
    expect(result.schools).toHaveLength(1);
    expect(result.schools[0]).toMatchObject({ id: "1", hasBoundary: true, catchmentCoverage: "available" });
    const url = String(fetchMock.mock.calls[0]?.[0]);
    expect(url).toContain("bbox=43.6000%2C-79.5000%2C43.7000%2C-79.3000");
    expect(url).toContain("level=elementary");
  });

  it("maps catchments with their dataset", async () => {
    stubFetch(200, {
      catchments: [
        {
          catchment_id: 7,
          school_id: "1",
          name: "A",
          level: "Secondary",
          rings: [[{ lat: 43.6, lng: -79.4 }, { lat: 43.61, lng: -79.4 }, { lat: 43.61, lng: -79.39 }]],
          dataset: { key: "catchments:yrdsb", label: "YRDSB", source_updated: "2026-05-01T00:00:00+00:00", verification: "automated" },
        },
        { catchment_id: 8, name: "Empty", rings: [] },
      ],
    });
    const result = await getCatchmentsInBounds(bounds);
    expect(result.catchments).toHaveLength(1);
    expect(result.catchments[0]).toMatchObject({ id: "7", schoolId: "1", level: "Secondary" });
    expect(result.catchments[0]?.dataset).toMatchObject({ key: "catchments:yrdsb", verification: "automated" });
  });

  it("returns null detail for unknown schools", async () => {
    stubFetch(404, { error: "School not found." });
    expect(await getSchoolDetail("999999")).toBeNull();
    expect(await getSchoolDetail("place:1,2")).toBeNull();
  });
});
