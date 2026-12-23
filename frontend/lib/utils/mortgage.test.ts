import { describe, expect, it } from "vitest";
import {
  estimateMortgage,
  insurancePremiumRate,
  minimumDownPayment,
  monthlyMortgagePayment,
} from "@/lib/utils/mortgage";

describe("monthlyMortgagePayment", () => {
  it("uses semi-annual compounding", () => {
    // $400,000 at 5% over 25 years: about $2,326.42 a month (Canadian convention).
    expect(monthlyMortgagePayment(400_000, 5, 25)).toBeCloseTo(2326.42, 1);
  });

  it("handles zero rate and zero loan", () => {
    expect(monthlyMortgagePayment(300_000, 0, 25)).toBeCloseTo(1000, 6);
    expect(monthlyMortgagePayment(0, 5, 25)).toBe(0);
  });
});

describe("minimumDownPayment", () => {
  it("follows the Canadian tiers", () => {
    expect(minimumDownPayment(400_000)).toBe(20_000);
    expect(minimumDownPayment(800_000)).toBe(55_000);
    expect(minimumDownPayment(1_500_000)).toBe(300_000);
  });
});

describe("insurancePremiumRate", () => {
  it("steps by down payment share and stops at 20%", () => {
    expect(insurancePremiumRate(600_000, 30_000)).toBe(0.04);
    expect(insurancePremiumRate(600_000, 60_000)).toBe(0.031);
    expect(insurancePremiumRate(600_000, 90_000)).toBe(0.028);
    expect(insurancePremiumRate(600_000, 120_000)).toBe(0);
    expect(insurancePremiumRate(1_600_000, 320_000)).toBe(0);
  });
});

describe("estimateMortgage", () => {
  it("adds the insurance premium to the loan under 20% down", () => {
    const e = estimateMortgage(500_000, 50_000, 5, 25);
    expect(e.belowMinimum).toBe(false);
    expect(e.insurance).toBeCloseTo(450_000 * 0.031, 6);
    expect(e.loan).toBeCloseTo(450_000 * 1.031, 6);
  });

  it("flags a down payment below the minimum", () => {
    const e = estimateMortgage(900_000, 40_000, 5, 25);
    expect(e.minimumDown).toBe(65_000);
    expect(e.belowMinimum).toBe(true);
  });
});
