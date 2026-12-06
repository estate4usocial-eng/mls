import { describe, expect, it } from "vitest";
import { joinPhone, splitPhone, toE164 } from "./phone";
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
  it("accepts other countries by E.164 length", () => {
    expect(validatePhone("+919876543210")).toBeNull();
    expect(validatePhone("+91 9876")).not.toBeNull();
  });
  it("still accepts legacy numbers without a code", () => {
    expect(validatePhone("416-555-0123")).toBeNull();
    expect(validatePhone("")).not.toBeNull();
  });
});
