import { buildListingHref, parseListingSearch, ASSIGNMENTS_PATH, PRECON_PATH } from "@/lib/utils/searchParams";

export type NavLinkItem = { label: string; href: string };

/** One browse entry for every inventory kind (resale, rentals, sold, precon, assignments). */
export const LISTINGS_NAV_LINK: NavLinkItem = { label: "Homes", href: "/listings?transaction_type=sale" };

/**
 * Nav sections that are a transaction of the unified search. Clicking them
 * opens /listings with that Transaction type selected; their own detail pages
 * (e.g. /preconstruction/<slug>) still light the same nav item.
 */
export const TRANSACTION_NAV_SECTIONS = [
  { transaction: "precon", path: "/preconstruction", detailPrefix: "/property/precon-" },
  { transaction: "assignment", path: "/assignments", detailPrefix: "/property/assignment-" },
] as const;

export function listingsHrefForTransaction(transaction: string): string {
  const path =
    transaction === "precon" ? PRECON_PATH : transaction === "assignment" ? ASSIGNMENTS_PATH : "/listings";
  return `${path}?transaction_type=${transaction}`;
}

/**
 * Point Preconstruction / Assignments nav entries (Studio or defaults) at the
 * unified search with the matching Transaction type, keeping their labels.
 */
export function withTransactionSectionLinks(links: NavLinkItem[]): NavLinkItem[] {
  return links.map((link) => {
    const path = link.href.split("?")[0].replace(/\/+$/, "");
    const section = TRANSACTION_NAV_SECTIONS.find((row) => row.path === path);
    return section ? { ...link, href: listingsHrefForTransaction(section.transaction) } : link;
  });
}

/**
 * "View all" for a homepage rail of one transaction: the Studio link when it
 * is a real target, else Homes with that transaction selected. Legacy
 * /preconstruction and /assignments index links map to the unified search.
 */
export function transactionActionHref(href: string | undefined, transaction: string): string {
  const value = href?.trim();
  if (!value) return listingsHrefForTransaction(transaction);
  return withTransactionSectionLinks([{ label: "", href: value }])[0].href;
}

/**
 * The link a saved Studio href means today: the old /preconstruction and
 * /assignments index pages become Homes with that transaction, and legacy
 * /listings queries (status=Active, tx=rent, status=Sold) are rewritten to
 * transaction_type. Anything else is returned unchanged.
 */
export function currentHref(href: string): string {
  const value = href.trim();
  const [rawPath, query = ""] = value.split("?");
  const path = rawPath.replace(/\/+$/, "");
  const section = TRANSACTION_NAV_SECTIONS.find((row) => row.path === path);
  if (section) return listingsHrefForTransaction(section.transaction);
  if (path === "/listings") return buildListingHref(parseListingSearch(query));
  return href;
}

/** The transaction a nav href selects on /listings, or null for plain Homes. */
export function navLinkTransaction(href: string): string | null {
  const [path, query = ""] = href.split("?");
  if (path !== "/listings" && path !== PRECON_PATH && path !== ASSIGNMENTS_PATH) return null;
  const tx = new URLSearchParams(query).get("transaction_type");
  return TRANSACTION_NAV_SECTIONS.some((row) => row.transaction === tx) ? tx : null;
}

/** True for buy/rent/sale nav items that should collapse into Listings. */
export function isListingsBrowseLink(link: NavLinkItem) {
  const path = link.href.split("?")[0];
  if (path !== "/listings") return false;
  const label = link.label.trim().toLowerCase();
  return (
    label === "buy" ||
    label === "rent" ||
    label === "for sale" ||
    label === "for rent" ||
    label === "sale" ||
    label === "listings" ||
    label === "homes"
  );
}

/**
 * Collapse Buy / Rent / For Sale CMS entries into one Listings link so Studio
 * and the public nav match the filter-bar model (sale vs rent is chosen on
 * /listings, not as separate header tabs).
 */
export function withUnifiedListingsLink(links: NavLinkItem[]): NavLinkItem[] {
  const ahead: NavLinkItem[] = [];
  const behind: NavLinkItem[] = [];
  let seenBrowse = false;
  for (const link of links) {
    if (isListingsBrowseLink(link)) {
      seenBrowse = true;
      continue;
    }
    if (seenBrowse) behind.push(link);
    else ahead.push(link);
  }
  const hasHomes = links.some(
    (link) => link.href.split("?")[0] === "/listings" && navLinkTransaction(link.href) === null,
  );
  if (!seenBrowse && !hasHomes) {
    return [LISTINGS_NAV_LINK, ...links];
  }
  if (!seenBrowse) return links;
  return [...ahead, LISTINGS_NAV_LINK, ...behind];
}
