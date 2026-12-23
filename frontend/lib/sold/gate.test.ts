import { describe, expect, it } from "vitest";
import {
  isRestrictedListingStatus,
  isSoldDataLocked,
  isSoldLocked,
  requireAuthForSold,
  safeClosePrice,
} from "@/lib/sold/gate";

describe("isSoldLocked", () => {
  it("detects envelope flags", () => {
    expect(isSoldLocked({ sold_locked: true })).toBe(true);
    expect(isSoldLocked({ sold_login_required: true })).toBe(true);
    expect(isSoldLocked({ access: "login_required" })).toBe(true);
    expect(isSoldLocked({ soldLocked: true })).toBe(true);
    expect(isSoldLocked({})).toBe(false);
  });
});

describe("isSoldDataLocked", () => {
  it("unlocks for authenticated users", () => {
    expect(
      isSoldDataLocked({
        isAuthenticated: true,
        soldLocked: true,
        status: "sold",
        transaction: "sold",
      }),
    ).toBe(false);
  });

  it("locks anonymous sold / off-market statuses", () => {
    expect(isSoldDataLocked({ isAuthenticated: false, status: "sold" })).toBe(true);
    expect(isSoldDataLocked({ isAuthenticated: false, status: "Expired" })).toBe(true);
    expect(isSoldDataLocked({ isAuthenticated: false, status: "leased" })).toBe(true);
    expect(isSoldDataLocked({ isAuthenticated: false, transaction: "sold" })).toBe(true);
    expect(isSoldDataLocked({ isAuthenticated: false, status: "active" })).toBe(false);
  });
});

describe("requireAuthForSold", () => {
  it("requires auth for sold search when logged out", () => {
    expect(
      requireAuthForSold({ isAuthenticated: false, transaction: "sold" }),
    ).toBe(true);
    expect(
      requireAuthForSold({ isAuthenticated: true, transaction: "sold" }),
    ).toBe(false);
    expect(
      requireAuthForSold({
        isAuthenticated: false,
        response: { sold_locked: true },
      }),
    ).toBe(true);
  });
});

describe("safeClosePrice", () => {
  it("never returns a price without a user", () => {
    expect(safeClosePrice(null, 500_000, false)).toBeNull();
    expect(safeClosePrice({ id: "u" } as never, 500_000, true)).toBeNull();
    expect(safeClosePrice({ id: "u" } as never, 500_000, false)).toBe(500_000);
  });
});

describe("isRestrictedListingStatus", () => {
  it("recognizes VOW-sensitive statuses", () => {
    expect(isRestrictedListingStatus("Closed")).toBe(true);
    expect(isRestrictedListingStatus("Withdrawn")).toBe(true);
    expect(isRestrictedListingStatus("Active")).toBe(false);
  });
});
