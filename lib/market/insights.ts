/**
 * Plain-language reading of a market for the Market Trends page: headline
 * figures, a few sentences, and a buyer/seller balance. Everything here is
 * computed from figures the page already shows; nothing is estimated.
 *
 * Balance uses the sales-to-new-listings ratio (SNLR), the measure CREA and
 * TRREB report: under 40% favours buyers, over 60% favours sellers.
 */

import type { SoldTrendPoint } from "@/lib/api/market";

export type ActivityMonth = { month: string; newListings: number };

export type Balance = {
  kind: "buyers" | "balanced" | "sellers";
  /** Sales ÷ new listings in the same month, 0–1+. */
  snlr: number;
  month: string;
  sold: number;
  newListings: number;
  /** For-sale homes ÷ average monthly sales over the last 3 months. */
  monthsOfInventory: number | null;
};

export type Insight = { tone: "up" | "down" | "neutral"; text: string };

export type MarketReading = {
  lastNew: ActivityMonth | null;
  /** Change of the last month's new listings against the month before, %. */
  newChangePct: number | null;
  latestSold: SoldTrendPoint | null;
  /** Change in median sold price from the first to the last month shown, %. */
  priceChangePct: number | null;
  firstSold: SoldTrendPoint | null;
  balance: Balance | null;
  insights: Insight[];
};

export const SNLR_BUYERS = 0.4;
export const SNLR_SELLERS = 0.6;

const pct = (now: number, then: number) => (then > 0 ? ((now - then) / then) * 100 : null);

/** "2026-11" → "November 2026" (or "November" when `short`). */
export function monthName(month: string, short = false): string {
  const [year, mm] = month.slice(0, 7).split("-").map(Number);
  if (!year || !mm) return month;
  const name = new Date(year, mm - 1, 1).toLocaleString("en-CA", { month: "long" });
  return short ? name : `${name} ${year}`;
}

function compactMoney(value: number): string {
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2).replace(/0$/, "")}M`;
  return `$${Math.round(value / 1000)}K`;
}

const n = (value: number) => Math.round(value).toLocaleString("en-CA");

export function balanceKind(snlr: number): Balance["kind"] {
  if (snlr < SNLR_BUYERS) return "buyers";
  if (snlr > SNLR_SELLERS) return "sellers";
  return "balanced";
}

export function readMarket({
  place,
  activity,
  activeNow,
  sold,
}: {
  place: string;
  /** Whole months, oldest first; null when unavailable. */
  activity: ActivityMonth[] | null;
  activeNow: number | null;
  /** Whole months with sales, oldest first; null when locked or unavailable. */
  sold: SoldTrendPoint[] | null;
}): MarketReading {
  const months = activity ?? [];
  const lastNew = months.at(-1) ?? null;
  const prevNew = months.at(-2) ?? null;
  const newChangePct = lastNew && prevNew ? pct(lastNew.newListings, prevNew.newListings) : null;

  const soldMonths = (sold ?? []).filter((month) => month.unitsSold > 0);
  const latestSold = soldMonths.at(-1) ?? null;
  const firstSold = soldMonths.length > 1 ? soldMonths[0]! : null;
  const priceChangePct =
    latestSold?.medianSoldPrice && firstSold?.medianSoldPrice
      ? pct(latestSold.medianSoldPrice, firstSold.medianSoldPrice)
      : null;

  // Balance needs sales and new listings for the same month.
  let balance: Balance | null = null;
  if (latestSold) {
    const key = latestSold.month.slice(0, 7);
    const sameMonth = months.find((month) => month.month.slice(0, 7) === key);
    if (sameMonth && sameMonth.newListings > 0) {
      const recent = soldMonths.slice(-3);
      const avgSales = recent.reduce((sum, month) => sum + month.unitsSold, 0) / recent.length;
      const snlr = latestSold.unitsSold / sameMonth.newListings;
      balance = {
        kind: balanceKind(snlr),
        snlr,
        month: key,
        sold: latestSold.unitsSold,
        newListings: sameMonth.newListings,
        monthsOfInventory: activeNow != null && avgSales > 0 ? activeNow / avgSales : null,
      };
    }
  }

  const insights: Insight[] = [];
  if (latestSold?.medianSoldPrice) {
    const change =
      priceChangePct !== null && firstSold
        ? `, ${priceChangePct >= 0 ? "up" : "down"} ${Math.abs(priceChangePct).toFixed(1)}% from ${monthName(firstSold.month)}`
        : "";
    insights.push({
      tone: priceChangePct === null ? "neutral" : priceChangePct >= 0 ? "up" : "down",
      text: `The median home in ${place} sold for ${compactMoney(latestSold.medianSoldPrice)} in ${monthName(latestSold.month, true)}${change}.`,
    });
  }
  if (latestSold?.saleToListRatio != null) {
    const ratio = Math.round(latestSold.saleToListRatio * 100);
    const days = latestSold.avgDaysOnMarket != null ? `, after ${Math.round(latestSold.avgDaysOnMarket)} days on market` : "";
    insights.push({
      tone: ratio >= 100 ? "up" : "neutral",
      text:
        ratio >= 100
          ? `Homes sold for ${ratio}% of their asking price on average${days}: many went over asking.`
          : `Homes sold for ${ratio}% of their asking price on average${days}, so there was room to negotiate.`,
    });
  }
  if (lastNew) {
    const change =
      newChangePct === null || !prevNew
        ? ""
        : Math.abs(newChangePct) < 1
          ? `, about the same as ${monthName(prevNew.month, true)}`
          : `, ${Math.abs(newChangePct).toFixed(0)}% ${newChangePct > 0 ? "more" : "fewer"} than ${monthName(prevNew.month, true)}`;
    insights.push({
      tone: "neutral",
      text: `${n(lastNew.newListings)} homes were newly listed for sale in ${monthName(lastNew.month, true)}${change}.`,
    });
  }
  if (balance) {
    const reading =
      balance.kind === "sellers"
        ? "a seller's market: homes are selling about as fast as they come up"
        : balance.kind === "buyers"
          ? "a buyer's market: far more homes are coming up than are selling"
          : "a balanced market";
    insights.push({
      tone: "neutral",
      text: `${n(balance.sold)} sales against ${n(balance.newListings)} new listings (${Math.round(balance.snlr * 100)}%) points to ${reading}.`,
    });
  }
  if (activeNow != null) {
    const supply =
      balance?.monthsOfInventory != null
        ? `, about ${balance.monthsOfInventory.toFixed(1)} months of supply at the recent pace of sales`
        : "";
    insights.push({ tone: "neutral", text: `${n(activeNow)} homes are for sale right now${supply}.` });
  }

  return { lastNew, newChangePct, latestSold, priceChangePct, firstSold, balance, insights };
}
