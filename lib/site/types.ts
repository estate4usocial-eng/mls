/** Documents the admin console edits. The backend is the source of truth for limits. */

export const SITE_KEYS = ["homepage", "chrome", "seo", "curated"] as const;
export type SiteKey = (typeof SITE_KEYS)[number];

export const SECTION_IDS = [
  "hero",
  "quickActions",
  "trendingCommunities",
  "featuredListings",
  "propertyTypes",
  "newPrecon",
  "newAssignments",
  "brokerageListings",
  "todaysNew",
  "highReturn",
  "marketDeals",
  "soldBelow",
  "profitableInvestments",
  "schools",
  "incentives",
  "marketIntelligence",
  "neighbourAlerts",
  "alertsCta",
  "thinkingOfSelling",
  "whyHomeAtlas",
  "research",
  "blog",
  "partners",
  "howItWorks",
  "dailyNews",
  "resources",
  "keywords",
] as const;

export type SectionId = (typeof SECTION_IDS)[number];

export interface SiteSection {
  id: SectionId;
  visible: boolean;
  content: Record<string, unknown>;
}

export interface HomepageDocument {
  sections: SiteSection[];
}

export interface LinkItem {
  label: string;
  href: string;
}

export interface ChromeDocument {
  announcement: { items: Array<LinkItem & { text: string }> };
  nav: { links: LinkItem[]; ctaLabel: string; ctaHref: string };
  footer: {
    bannerEyebrow: string;
    bannerHeading: string;
    bannerLabel: string;
    bannerHref: string;
    blurb: string;
    /**
     * The five built-in networks (each at most once), then up to
     * MAX_CUSTOM_SOCIALS "custom" profiles — any other network, with its own label.
     */
    socials: Array<{
      network: SocialNetworkKey | "custom";
      href: string;
      label?: string;
      /** Custom only: an icon key from SOCIAL_ICON_OPTIONS or an uploaded https image. Empty = auto. */
      icon?: string;
    }>;
    columns: Array<{ heading: string; links: LinkItem[] }>;
  };
  contact: {
    whatsapp: string;
    name?: string;
    title?: string;
    email?: string;
    /** Brokerage of record, shown with the agent details in the footer. */
    brokerage?: string;
    /** Brokerage logo beside the agent details in the footer. Blank hides it. */
    brokerageLogoUrl?: string;
    brokerageLogoAlt?: string;
    phones?: Array<{ label: string; display: string }>;
    address?: string;
    mapUrl?: string;
    hours?: Array<{ days: string; hours: string }>;
  };
  /** Seller reviews on /sell. Older publishes lack it; the section hides while empty. */
  testimonials?: TestimonialsBlock;
}

export interface Testimonial {
  quote: string;
  name: string;
  /** e.g. "Sold a detached home in Mississauga". */
  detail: string;
  /** Where the review was left, e.g. "Google review". */
  source: string;
  /** 1–5 stars; 0 shows no stars. */
  rating: number;
  /** Reviewer photo; blank shows their initials. */
  photoUrl: string;
}

export interface TestimonialsBlock {
  eyebrow: string;
  heading: string;
  items: Testimonial[];
}

export const TESTIMONIALS_MAX = 12;

export interface SeoDocument {
  title: string;
  description: string;
  shareImageUrl: string;
  shareImageAlt: string;
}

/** Re-export for Studio; pages live in lib/seo/curatedPages. */
export type { CuratedDocument } from "@/lib/seo/curatedPages";

export interface SiteRecord<T> {
  key: SiteKey;
  draft: T;
  published: T;
  updatedAt: string;
  publishedAt: string | null;
  dirty: boolean;
}

export interface SiteRevision {
  id: number;
  createdAt: string;
  createdBy: string;
}

export const SECTION_META: Record<SectionId, { label: string; summary: string; canHide: boolean }> = {
  hero: {
    label: "Hero",
    summary:
      "Background photo, heading, AI “Try” prompts, and the Filters-tab dropdowns (intents, prices, beds/baths). Home types come from the listings database.",
    canHide: false,
  },
  quickActions: { label: "Quick actions", summary: "The Buy, Rent, Preconstruction, and Sell cards under the hero.", canHide: true },
  trendingCommunities: { label: "Trending cities", summary: "Heading and which cities lead the row, from every city with active listings. Chosen cities come first in your order; at least 8 tiles show, the rest filled with the most active cities.", canHide: true },
  featuredListings: {
    label: "Featured listings",
    summary:
      "Heading around the rail (3 cards). View All opens /featured-listings. Admin pins lead; empty slots follow search history and IP city.",
    canHide: true,
  },
  propertyTypes: {
    label: "Property types",
    summary:
      "Every property type in the listings database shows by itself, with live counts, most homes first. The cards below are the extra tiles after them (Luxury, Open Houses).",
    canHide: true,
  },
  newPrecon: {
    label: "New pre-construction projects",
    summary:
      "Heading and View all link (8 cards). Projects pinned under Pre-con (Feature on the homepage) lead by position; the newest published projects fill the rest. View all opens Homes with Preconstruction selected.",
    canHide: true,
  },
  newAssignments: {
    label: "New assignments",
    summary:
      "Heading and View all link (8 cards). Assignments pinned on their review page lead by position; the newest approved assignments fill the rest. View all opens Homes with Assignments selected.",
    canHide: true,
  },
  brokerageListings: {
    label: "Sponsored listings",
    summary:
      "Heading and View all link (3 cards). Listings pinned under Homepage pins → Sponsored listings first, then the MLS® listings chosen under Listings → Sponsored listings. View all opens /sponsored-listings. Hidden when there are none.",
    canHide: true,
  },
  todaysNew: {
    label: "Today's new listings",
    summary: "3 cards from the last 24 hours. View All opens /todays-new. Subtitle stays automatic.",
    canHide: true,
  },
  highReturn: {
    label: "High return",
    summary: "Heading and caption (3 cards). View All opens /high-return. Pins are set under High return homes.",
    canHide: true,
  },
  marketDeals: {
    label: "Market deals",
    summary:
      "Heading only. Below-Market Deals, Detached Under $1M and Power of Sale open the matching search under Keywords (below-market-deals, detached-under-1m, power-of-sale) and show its live count; edit the keywords there. Disabling a search hides its card. Just Sold opens sold listings.",
    canHide: true,
  },
  soldBelow: {
    label: "Sold below purchase",
    summary:
      "Heading only. Cards come from live sold-below feed, preferring visitor search history and IP city.",
    canHide: true,
  },
  profitableInvestments: {
    label: "Profitable investments",
    summary:
      "3 cards of homes that sold again above their previous close (last 24 months). View All opens /profitable-investments.",
    canHide: true,
  },
  schools: {
    label: "Top-rated schools",
    summary:
      "Heading and optional school names. Named cards lead when they match Ministry schools; otherwise EQAO results follow visitor search history and IP city.",
    canHide: true,
  },
  incentives: {
    label: "Buyer incentives",
    summary: "Heading and View all link (3 homepage cards). Pin programs under Incentives via Order; /incentives lists all.",
    canHide: true,
  },
  marketIntelligence: { label: "Market intelligence", summary: "Heading only. The snapshot figures stay live.", canHide: true },
  neighbourAlerts: {
    label: "Neighbour alerts",
    summary:
      "Heading, bullets, and WhatsApp message. Activity cards come from the live feed, preferring visitor search history and IP city.",
    canHide: true,
  },
  alertsCta: { label: "Smart alerts", summary: "Heading and the three alert labels. The form still saves real alerts.", canHide: true },
  thinkingOfSelling: { label: "Thinking of selling", summary: "The split call-to-action, buttons, and photo. Below it, four fixed seller-tool cards link to Home evaluation, Realtor analysis, List your property and the assignment enquiry.", canHide: true },
  whyHomeAtlas: { label: "Why HomeAtlas", summary: "The advantage cards.", canHide: true },
  research: {
    label: "Research and insights",
    summary:
      "Heading copy. The cards (photo + link) come from Studio → Research cards: the first three show here and /research lists them all. The cards below only show if none is published.",
    canHide: true,
  },
  blog: {
    label: "Latest from the blog",
    summary:
      "Heading, description and All articles link. The three newest published blog posts show below it; /blog lists them all. Hidden when no post is published.",
    canHide: true,
  },
  partners: {
    label: "Trusted connections",
    summary: "Heading and View all link (3 homepage cards). Pin partners under Partners via Order; /partners lists all.",
    canHide: true,
  },
  howItWorks: { label: "How it works", summary: "Steps and the WhatsApp message.", canHide: true },
  dailyNews: {
    label: "Daily news",
    summary: "Heading and the newsletter blurb. Headlines come from news feeds every hour; hide any in Studio → News.",
    canHide: true,
  },
  resources: {
    label: "Resources and guides",
    summary:
      "Heading and View All link. The cards are the first four from Studio → Resources (files and links); the cards below only show if none is published.",
    canHide: true,
  },
  keywords: {
    label: "Keyword searches",
    summary:
      "Heading copy for this homepage block. Use Open Keyword searches editor (or Listings → Keyword searches) to map chips to search filters and/or pinned MLS® numbers on /homes pages.",
    canHide: true,
  },
};

export type SocialNetworkKey = "facebook" | "instagram" | "youtube" | "x" | "linkedin";
/** Other social profiles a site can add beyond the five built-in networks. */
export const MAX_CUSTOM_SOCIALS = 10;
