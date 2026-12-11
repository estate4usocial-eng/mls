import { describe, expect, it, vi, afterEach } from "vitest";
import { fetchSchoolBoundary } from "./schoolBoundaries";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("fetchSchoolBoundary", () => {
  it("returns a downsampled ring from a spatial ArcGIS hit", async () => {
    const denseRing = Array.from({ length: 80 }, (_, i) => [
      -79.5 - (i % 8) * 0.01,
      44 + Math.floor(i / 8) * 0.01,
    ]);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          features: [
            {
              type: "Feature",
              geometry: { type: "Polygon", coordinates: [denseRing] },
              properties: {
                "ARCGISADMIN.Schools.SCHNAME": "Our Lady of Grace",
                "ARCGISADMIN.Schools.MIDENT": 123456,
              },
            },
          ],
        }),
      })),
    );

    const hit = await fetchSchoolBoundary({
      name: "Our Lady of Grace Catholic Elementary School",
      latitude: 44.006,
      longitude: -79.466,
      board: "York Catholic District School Board",
    });

    expect(hit).not.toBeNull();
    expect(hit!.schoolName).toBe("Our Lady of Grace");
    expect(hit!.source).toMatch(/York Catholic/);
    expect(hit!.ring.length).toBeGreaterThanOrEqual(3);
    expect(hit!.ring.length).toBeLessThanOrEqual(48);
    expect(hit!.mident).toBe("123456");
  });

  it("returns null when board layers have no match", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ features: [] }),
      })),
    );

    const hit = await fetchSchoolBoundary({
      name: "Northern Secondary School",
      latitude: 43.7,
      longitude: -79.4,
      board: "Toronto District School Board",
    });

    expect(hit).toBeNull();
  });
});
