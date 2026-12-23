/**
 * Inline section data from HomeAtlasUI/src/pages/HomePage.tsx, ported where a
 * live feed does not yet own the rail (e.g. keyword deal cards, incentives).
 *
 * Sold-below is live via mls-backend and must never use sample cards here.
 */

/* GTA MARKET DEALS (reference L548-588) */

export type DealIcon = "distress" | "detached" | "powerOfSale" | "sold";
export type DealBadgeTone = "gold" | "navy" | "dark";

export interface MarketDeal {
  title: string;
  desc: string;
  icon: DealIcon;
  badge: string;
  badgeTone: DealBadgeTone;
  /**
   * Studio keyword search (Studio → Keywords) the card opens. Its link, live
   * listing count and visibility all follow that search, so when an admin
   * edits the keywords or filters the card and its page change with them.
   */
  slug?: string;
  /** Cards not tied to a keyword search: fixed link and label. */
  href?: string;
  count?: string;
}

export const marketDeals: MarketDeal[] = [
  {
    title: "Below-Market Deals",
    desc: "Properties priced to move fast — motivated sellers, below-market opportunities.",
    icon: "distress",
    badge: "Urgent",
    badgeTone: "gold",
    slug: "below-market-deals",
  },
  {
    title: "Detached Under $1M in GTA",
    desc: "Rare detached homes under $1 million in the Greater Toronto Area.",
    icon: "detached",
    badge: "Value",
    badgeTone: "navy",
    slug: "detached-under-1m",
  },
  {
    title: "Power of Sale",
    desc: "Court-ordered and lender-owned properties — often below market value.",
    icon: "powerOfSale",
    badge: "Legal",
    badgeTone: "dark",
    slug: "power-of-sale",
  },
  {
    title: "Just Sold",
    desc: "See the latest sold transactions to understand true market value.",
    icon: "sold",
    badge: "Recent",
    badgeTone: "gold",
    count: "189 sold",
    href: "/listings?transaction_type=sold",
  },
];

/* BUYER'S INCENTIVES (reference L717-723) */

export type IncentiveIcon = "home" | "savings" | "green" | "construction" | "equity" | "retirement";

/* Homepage cards come only from Studio; there is no placeholder list. */

/* MARKET INTELLIGENCE (reference L768-819) */

export interface MarketStat {
  label: string;
  value: string;
  change: string;
  up: boolean;
}

export const gtaMarketSnapshot: MarketStat[] = [
  { label: "Avg. Sale Price", value: "$1,056K", change: "+3.2%", up: true },
  { label: "Days on Market", value: "24 days", change: "-5 days", up: false },
  { label: "Mortgage Rate", value: "5.14%", change: "+0.25%", up: true },
];

export const marketReportCities = ["Toronto", "Mississauga", "Vaughan", "Oakville"] as const;

export const soldDataTeaser: Array<{ label: string; value: string; highlight?: boolean }> = [
  { label: "Last 90 days", value: "1,842 homes" },
  { label: "Avg. sold price", value: "$1.08M" },
  { label: "Over asking", value: "62% of homes", highlight: true },
];
