import { describe, expect, it } from "vitest";
import { detailKind } from "@/lib/seo/urls";
import { isLibraryIcon, libraryIconName } from "@/lib/icons/library";
import { assignmentPublicId, parsePublicId, preconPublicId } from "./publicId";

describe("public listing ids", () => {
  it("formats pre-con as HA and assignments as HAA", () => {
    expect(preconPublicId(42)).toBe("HA142");
    expect(assignmentPublicId(45)).toBe("HAA145");
  });

  it("parses both back, case-insensitively", () => {
    expect(parsePublicId("HA142")).toEqual({ kind: "precon", id: 42 });
    expect(parsePublicId("haa145")).toEqual({ kind: "assignment", id: 45 });
    expect(parsePublicId("HA100")).toBeNull();
    expect(parsePublicId("W1234567")).toBeNull();
  });

  it("opens /property/<id> for display ids", () => {
    expect(detailKind("HAA145")).toEqual({ kind: "assignment", segment: "45" });
    expect(detailKind("HA142")).toEqual({ kind: "precon", segment: "42" });
    expect(detailKind("W1234567").kind).toBe("mls");
  });
});

describe("library icons", () => {
  it("accepts lucide:<kebab-name> only", () => {
    expect(libraryIconName("lucide:house-plus")).toBe("house-plus");
    expect(isLibraryIcon("buy")).toBe(false);
    expect(isLibraryIcon("lucide:House")).toBe(false);
  });
});
