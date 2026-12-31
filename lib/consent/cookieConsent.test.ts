import { describe, expect, it } from "vitest";
import { ACCEPT_ALL, parseConsent, REJECT_ALL } from "@/lib/consent/cookieConsent";

describe("parseConsent", () => {
  it("keeps choices saved by the old bar", () => {
    expect(parseConsent("accepted")).toEqual(ACCEPT_ALL);
    expect(parseConsent("essential")).toEqual(REJECT_ALL);
  });
  it("reads individual choices, and only an explicit true allows", () => {
    expect(parseConsent('{"analytics":true,"marketing":false}')).toEqual({ analytics: true, marketing: false });
    expect(parseConsent('{"analytics":"yes"}')).toEqual(REJECT_ALL);
  });
  it("asks again when nothing usable is saved", () => {
    for (const value of [null, "", "null", "{oops"]) expect(parseConsent(value)).toBeNull();
  });
});
