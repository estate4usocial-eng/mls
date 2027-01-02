import { describe, expect, it } from "vitest";
import { IDLE_LIMIT_MS, IDLE_WARNING_MS, KEEP_ALIVE_MS, idleAction } from "@/lib/auth/idle";
import { PRIVACY, TERMS } from "@/lib/content/company";
import { canViewSold } from "@/lib/sold/gate";
import type { AuthUser } from "@/lib/types/domain";
import { creaListingId, creaViewUrl } from "./creaAnalytics";
import { CREA_ACCURACY, CREA_COPYRIGHT, CREA_OPERATOR, CREA_TRADEMARKS, realtorListingUrl } from "./notices";

describe("realtorListingUrl", () => {
  it("completes the feed's link and refuses anything else", () => {
    expect(realtorListingUrl("www.realtor.ca/real-estate/1/x")).toBe("https://www.realtor.ca/real-estate/1/x");
    expect(realtorListingUrl("http://realtor.ca/a")).toBe("https://realtor.ca/a");
    expect(realtorListingUrl("https://notrealtor.ca/a")).toBeNull();
    expect(realtorListingUrl("javascript:alert(1)")).toBeNull();
    expect(realtorListingUrl(null)).toBeNull();
  });
});

describe("creaViewUrl", () => {
  const base = { destinationId: "123", deviceId: "abc", referrer: "https://homeatlas.ca/" };
  it("reports DDF listings only", () => {
    const url = new URL(creaViewUrl({ ...base, listingId: "30613340" })!);
    expect(url.searchParams.get("ListingID")).toBe("30613340");
    expect(url.searchParams.get("UUID")).toBe("abc-123");
    expect(url.searchParams.get("EventType")).toBe("view");
    expect(creaViewUrl({ ...base, listingId: "W14275048" })).toBeNull();
    expect(creaViewUrl({ ...base, listingId: "1", destinationId: "" })).toBeNull();
  });
});

describe("idleAction", () => {
  const now = 10 * IDLE_LIMIT_MS;
  const at = (idle: number, kept = 0, warned = false) =>
    idleAction({ now, lastActive: now - idle, lastKeepAlive: now - kept, warned });
  it("warns, then signs out after an hour", () => {
    expect(at(0)).toBe("none");
    expect(at(IDLE_WARNING_MS)).toBe("warn");
    expect(at(IDLE_WARNING_MS, 0, true)).toBe("none");
    expect(at(IDLE_LIMIT_MS, 0, true)).toBe("sign-out");
  });
  it("keeps only an active session alive", () => {
    expect(at(1000, KEEP_ALIVE_MS)).toBe("keep-alive");
    expect(at(KEEP_ALIVE_MS + 1000, KEEP_ALIVE_MS)).toBe("none");
  });
});

describe("canViewSold", () => {
  const user = (soldAccess: AuthUser["soldAccess"]) => ({ id: 1, soldAccess }) as AuthUser;
  it("needs an account that accepted the Terms", () => {
    expect(canViewSold(null)).toBe(false);
    expect(canViewSold(user("terms"))).toBe(false);
    expect(canViewSold(user("reconfirm"))).toBe(false);
    expect(canViewSold(user("ok"))).toBe(true);
  });
});

describe("legal pages", () => {
  const terms = TERMS.map((section) => section.body).join("\n");
  it("carries CREA's texts word for word", () => {
    for (const text of [CREA_TRADEMARKS, CREA_ACCURACY, CREA_COPYRIGHT, CREA_OPERATOR]) expect(terms).toContain(text);
  });
  it("covers what the VOW rules ask the Terms to say", () => {
    for (const phrase of [
      "lawful broker-consumer relationship",
      "personal, non-commercial use",
      "bona fide interest",
      "copy, redistribute",
      "ownership of, and the validity of",
      "data mining",
      "financial obligation",
      "representation agreement",
      "to verify compliance",
    ]) expect(terms).toContain(phrase);
  });
  it("asks for privacy consent in bold", () => {
    const bold = PRIVACY.filter((section) => section.strong).map((section) => section.body).join(" ");
    expect(bold).toMatch(/PropTx/);
    expect(bold).toMatch(/consent/);
    expect(bold).toMatch(/audit/);
  });
});

describe("creaListingId", () => {
  it("reads the DDF id from the REALTOR.ca link", () => {
    expect(creaListingId("https://www.realtor.ca/real-estate/30613340/some-home")).toBe("30613340");
    expect(creaListingId("https://www.realtor.ca/")).toBeNull();
    expect(creaListingId(null)).toBeNull();
  });
});
