import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchSchoolBoundary, getZonedSchools, isMinistrySchoolId } from "./schoolBoundaries";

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
