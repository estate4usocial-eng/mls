import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isWithinBoundary, type BoundaryFeature } from "./boundaries";

function outline(slug: string): BoundaryFeature {
  const data = JSON.parse(readFileSync(join(process.cwd(), "public/boundaries", `${slug}.json`), "utf8"));
  return { type: "Feature", properties: { name: data.name }, geometry: data.geometry };
}

describe("isWithinBoundary", () => {
  const woolwich = outline("woolwich");

  it("keeps homes inside the outline", () => {
    expect(isWithinBoundary(43.5999, -80.5537, woolwich)).toBe(true); // Elmira
  });

  it("drops homes the feed placed far from their city", () => {
    expect(isWithinBoundary(43.140086, -79.232353, woolwich)).toBe(false); // near Niagara
    expect(isWithinBoundary(43.161769, -80.27768, woolwich)).toBe(false); // near Brantford
  });

  it("keeps homes just past the simplified line", () => {
    const square: BoundaryFeature = {
      type: "Feature",
      properties: { name: "Square" },
      geometry: { type: "Polygon", coordinates: [[[-80, 43], [-79.9, 43], [-79.9, 43.1], [-80, 43.1], [-80, 43]]] },
    };
    expect(isWithinBoundary(43.05, -79.895, square)).toBe(true); // ~0.4 km out
    expect(isWithinBoundary(43.05, -79.85, square)).toBe(false); // ~4 km out
  });
});
