import { describe, expect, it } from "vitest";
import {
  ONLY_CANADA_US_PHONE,
  PHONE_COUNTRIES,
  joinPhone,
  otpPhoneError,
  phoneCountryError,
  splitPhone,
  toE164,
} from "./phone";
import { validatePhone } from "./validation";

describe("splitPhone", () => {
  it("treats a bare number as Canadian, as typed", () => {
    expect(splitPhone("416 555 0123")).toEqual({ country: "CA", national: "416 555 0123" });
    expect(splitPhone("")).toEqual({ country: "CA", national: "" });
  });
  it("reads the country from a +code", () => {
    expect(splitPhone("+14165550123")).toEqual({ country: "CA", national: "4165550123" });
    expect(splitPhone("+91 98765 43210")).toEqual({ country: "IN", national: "98765 43210" });
    expect(splitPhone("+971501234567")).toEqual({ country: "AE", national: "501234567" });
    expect(splitPhone("+44 7911 123456")).toEqual({ country: "GB", national: "7911 123456" });
  });
  it("prefers the longest dial code (+852 over +8x)", () => {
    expect(splitPhone("+85291234567").country).toBe("HK");
  });
});

describe("joinPhone", () => {
  it("gives E.164 for a complete number", () => {
    expect(joinPhone("+1", "(416) 555-0123")).toBe("+14165550123");
    expect(joinPhone("+44", "07911 123456")).toBe("+447911123456");
  });
  it("keeps a half-typed number with its code so validation can explain", () => {
    expect(joinPhone("+1", "416 555")).toBe("+1 416 555");
  });
  it("is empty when nothing was typed", () => {
    expect(joinPhone("+91", "  ")).toBe("");
  });
  it("round-trips through splitPhone", () => {
    const stored = joinPhone("+91", "98765 43210");
    const { country, national } = splitPhone(stored);
    expect(country).toBe("IN");
    expect(toE164(national, "+91")).toBe(stored);
  });
});

describe("validatePhone with country codes", () => {
  it("needs all 10 digits for +1", () => {
    expect(validatePhone("+1 416555012")).not.toBeNull();
    expect(validatePhone("+14165550123")).toBeNull();
    expect(validatePhone("+141655501234")).not.toBeNull();
  });
  it("refuses numbers from outside Canada and the US", () => {
    for (const phone of ["+919876543210", "+91 9876", "+447911123456", "+18765551234", "876-555-1234"]) {
      expect(validatePhone(phone), phone).toBe(ONLY_CANADA_US_PHONE);
    }
  });
  it("still accepts legacy numbers without a code", () => {
    expect(validatePhone("416-555-0123")).toBeNull();
    expect(validatePhone("1 416 555 0123")).toBeNull();
    expect(validatePhone("416 555")).not.toBeNull();
    expect(validatePhone("")).not.toBeNull();
  });
});

describe("phoneCountryError", () => {
  it("passes Canadian and US numbers, finished or not", () => {
    for (const phone of ["", "+14165550123", "+1 416 555", "416 555 0123", "+12125550123", "+17875550123"]) {
      expect(phoneCountryError(phone), phone).toBeNull();
    }
  });
  it("flags other country codes and +1 Caribbean area codes", () => {
    for (const phone of ["+91 98765", "+447911123456", "+18765551234", "18095551234", "242 555 1234"]) {
      expect(phoneCountryError(phone), phone).toBe(ONLY_CANADA_US_PHONE);
    }
  });
  it("offers Canada and the US only", () => {
    expect(PHONE_COUNTRIES).toEqual(["CA", "US"]);
  });
});

describe("otpPhoneError", () => {
  it("allows Canadian and US numbers, US territories included", () => {
    for (const phone of ["+14165550123", "+16475550123", "+12125550123", "+17875550123"]) {
      expect(otpPhoneError(phone), phone).toBeNull();
    }
  });

  it("refuses other countries, including the ones that share +1", () => {
    for (const phone of ["+919876543210", "+447911123456", "+18765551234", "+18095551234", "+12425551234"]) {
      expect(otpPhoneError(phone), phone).toMatch(/Canadian or US/);
    }
  });

  it("refuses toll-free, premium and malformed numbers", () => {
    for (const phone of ["+18005550123", "+19005550123", "+14111234567", "+10165550123", "+1416555"]) {
      expect(otpPhoneError(phone), phone).toMatch(/valid mobile number/);
    }
  });
});
