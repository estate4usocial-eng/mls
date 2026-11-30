export type NavLinkItem = { label: string; href: string };

export const LISTINGS_NAV_LINK: NavLinkItem = { label: "Listings", href: "/listings" };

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
  if (!seenBrowse && !links.some((link) => link.href.split("?")[0] === "/listings")) {
    return [LISTINGS_NAV_LINK, ...links];
  }
  if (!seenBrowse) return links;
  return [...ahead, LISTINGS_NAV_LINK, ...behind];
}
