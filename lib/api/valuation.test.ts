import { describe, expect, it } from "vitest";
import { fullAddress } from "@/lib/api/valuation";

describe("fullAddress", () => {
  it.each([
    ["603-365 Church Street, Toronto, ON M5B 1Z9", "Toronto (Church-Yonge Corridor)", "M5B1Z9", "603-365 Church Street, Toronto, ON M5B 1Z9"],
    ["84 DORSET DR", "Brampton (Southgate)", "L6T 2Y9", "84 DORSET DR, Brampton, L6T 2Y9"],
    ["86 Dorset Drive", "Brampton", "", "86 Dorset Drive, Brampton"],
    ["", "Brampton", "", "Brampton"],
  ])("%s / %s", (address, city, postalCode, line) => {
    expect(fullAddress({ address, city, postalCode })).toBe(line);
  });
});
