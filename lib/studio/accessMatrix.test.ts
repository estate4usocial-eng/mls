import { describe, expect, it } from "vitest";
import type { AccessCatalogue } from "@/lib/studio/access";
import {
  buildMatrix,
  columnCoverage,
  diffPermissions,
  effectivePermissions,
  normalizePermissions,
  onlyKnown,
  overrideState,
  pruneOverrides,
  rowCoverage,
  sameOverrides,
  samePermissions,
  setColumn,
  setRow,
  toggleOverride,
  togglePermission,
  withViewRule,
} from "@/lib/studio/accessMatrix";

const catalogue: AccessCatalogue = {
  actions: [
    { key: "view", label: "View", description: "", sensitive: false },
    { key: "edit", label: "Edit", description: "", sensitive: false },
    { key: "publish", label: "Publish", description: "", sensitive: false },
    { key: "export", label: "Export", description: "", sensitive: true },
  ],
  modules: [
    { key: "dashboard", label: "Dashboard", description: "", actions: ["view", "export"] },
    { key: "listings", label: "Listings", description: "", actions: ["view", "edit", "publish"] },
    { key: "integrations", label: "Integrations", description: "", actions: ["view", "edit"] },
  ],
};

const matrix = buildMatrix(catalogue);
const row = (key: string) => matrix.rows.find((r) => r.module === key)!;

describe("buildMatrix", () => {
  it("builds one column per action and marks unsupported cells", () => {
    expect(matrix.columns.map((c) => c.action)).toEqual(["view", "edit", "publish", "export"]);
    expect(matrix.columns[3].sensitive).toBe(true);
    expect(row("dashboard").cells.map((c) => c.supported)).toEqual([true, false, false, true]);
    expect(row("listings").cells[2].code).toBe("listings.publish");
  });

  it("lists every supported code in catalogue order", () => {
    expect(matrix.codes).toEqual([
      "dashboard.view",
      "dashboard.export",
      "listings.view",
      "listings.edit",
      "listings.publish",
      "integrations.view",
      "integrations.edit",
    ]);
  });

  it("drops unknown codes", () => {
    expect(onlyKnown(["listings.view", "roles.edit", "listings.view"], matrix)).toEqual(["listings.view"]);
  });
});

describe("toggling", () => {
  it("toggles one code and keeps the list sorted and unique", () => {
    expect(togglePermission(["b.view", "a.view"], "c.view")).toEqual(["a.view", "b.view", "c.view"]);
    expect(togglePermission(["a.view", "b.view"], "a.view")).toEqual(["b.view"]);
    expect(togglePermission(["a.view"], "a.view", true)).toEqual(["a.view"]);
    expect(togglePermission([], "a.view", false)).toEqual([]);
  });

  it("sets a row to only the actions the module supports", () => {
    expect(setRow([], row("dashboard"), true)).toEqual(["dashboard.export", "dashboard.view"]);
    expect(setRow(["dashboard.view", "listings.view"], row("dashboard"), false)).toEqual(["listings.view"]);
  });

  it("sets a column across modules that support the action", () => {
    expect(setColumn([], matrix, "edit", true)).toEqual(["integrations.edit", "listings.edit"]);
    expect(setColumn(["listings.edit", "listings.view"], matrix, "edit", false)).toEqual(["listings.view"]);
  });

  it("reports row and column coverage", () => {
    expect(rowCoverage([], row("listings"))).toBe("none");
    expect(rowCoverage(["listings.view"], row("listings"))).toBe("some");
    expect(rowCoverage(["listings.view", "listings.edit", "listings.publish"], row("listings"))).toBe("all");
    expect(columnCoverage(["dashboard.export"], matrix, "export")).toBe("all");
    expect(columnCoverage([], matrix, "view")).toBe("none");
  });

  it("brings view along with any other action, and clears the row when view goes", () => {
    const on = withViewRule(["listings.publish"], row("listings"), "listings.publish");
    expect(on).toEqual(["listings.publish", "listings.view"]);
    const off = withViewRule(["listings.edit", "listings.publish", "dashboard.view"], row("listings"), "listings.view");
    expect(off).toEqual(["dashboard.view"]);
    // Turning a non-view action off leaves view alone.
    expect(withViewRule(["listings.view"], row("listings"), "listings.edit")).toEqual(["listings.view"]);
  });
});

describe("diffing", () => {
  it("reports added and removed codes", () => {
    expect(diffPermissions(["a.view", "a.edit"], ["a.view", "b.view"])).toEqual({
      added: ["b.view"],
      removed: ["a.edit"],
    });
  });

  it("treats order and duplicates as equal", () => {
    expect(samePermissions(["b", "a", "a"], ["a", "b"])).toBe(true);
    expect(samePermissions(["a"], ["a", "b"])).toBe(false);
    expect(normalizePermissions(["b", "a", "b"])).toEqual(["a", "b"]);
  });
});

describe("member overrides", () => {
  const role = ["listings.view", "listings.edit"];

  it("classifies each cell against the role", () => {
    const overrides = { granted: ["dashboard.view"], revoked: ["listings.edit"] };
    expect(overrideState(role, overrides, "listings.view")).toBe("role");
    expect(overrideState(role, overrides, "listings.edit")).toBe("revoked");
    expect(overrideState(role, overrides, "dashboard.view")).toBe("granted");
    expect(overrideState(role, overrides, "dashboard.export")).toBe("none");
  });

  it("computes (role ∪ granted) − revoked", () => {
    expect(effectivePermissions(role, { granted: ["dashboard.view"], revoked: ["listings.edit"] })).toEqual([
      "dashboard.view",
      "listings.view",
    ]);
  });

  it("toggles a role code between inherited and revoked", () => {
    const once = toggleOverride(role, { granted: [], revoked: [] }, "listings.edit");
    expect(once).toEqual({ granted: [], revoked: ["listings.edit"] });
    expect(toggleOverride(role, once, "listings.edit")).toEqual({ granted: [], revoked: [] });
  });

  it("toggles a non-role code between off and granted", () => {
    const once = toggleOverride(role, { granted: [], revoked: [] }, "dashboard.view");
    expect(once).toEqual({ granted: ["dashboard.view"], revoked: [] });
    expect(toggleOverride(role, once, "dashboard.view")).toEqual({ granted: [], revoked: [] });
  });

  it("keeps granted and revoked disjoint", () => {
    // A stale grant of a code the role now has is dropped when the cell is revoked.
    const next = toggleOverride(role, { granted: ["listings.edit"], revoked: [] }, "listings.edit");
    expect(next).toEqual({ granted: [], revoked: ["listings.edit"] });
  });

  it("prunes overrides that change nothing", () => {
    expect(pruneOverrides(role, { granted: ["listings.view", "dashboard.view"], revoked: ["listings.edit", "news.view"] })).toEqual({
      granted: ["dashboard.view"],
      revoked: ["listings.edit"],
    });
  });

  it("compares override sets", () => {
    expect(sameOverrides({ granted: ["a", "b"], revoked: [] }, { granted: ["b", "a"], revoked: [] })).toBe(true);
    expect(sameOverrides({ granted: [], revoked: ["a"] }, { granted: ["a"], revoked: [] })).toBe(false);
  });
});
