import { isMlsTransaction } from "@/lib/search/filterSchema";
import type { ListingQuery } from "@/lib/types/domain";
import { buildListingHref, buildListingQueryString } from "@/lib/utils/searchParams";

type Tab = "sale" | "rent" | "sold";

const TABS: readonly Tab[] = ["sale", "rent", "sold"];
const LABEL: Record<Tab, string> = { sale: "For sale", rent: "For rent", sold: "Sold" };
const STATE: Record<Tab, string> = { sale: "for sale", rent: "for rent", sold: "sold" };
/** An MLS® number: "X12027878", or digits only for other Ontario boards. */
const MLS_NUMBER = /^[A-Za-z]?\d{6,9}$/;

/** What was typed plus where: the filters of one tab don't carry to another. */
function lookup(query: ListingQuery, transaction: ListingQuery["transaction"]): ListingQuery {
  const { search, city, area, postalCodes } = query;
  return { search, city, area, postalCodes, transaction };
}

/** Search string that counts the typed text in every tab, or null when nothing was typed. */
export function otherTypesSearch(query: ListingQuery): string | null {
  const transaction = query.transaction ?? "sale";
  if (!query.search?.trim() || !isMlsTransaction(transaction)) return null;
  return buildListingQueryString(lookup(query, transaction));
}

export interface OtherTypesMessage {
  title: string;
  description: string;
  /** One per tab that has the home, the likeliest first. */
  links: Array<{ label: string; href: string }>;
}

/**
 * Message for an empty search whose home is listed under another tab: a sold
 * home looked up under For sale, a rental under Sold, and so on. Null when no
 * tab has it, or when this tab does and a filter is hiding it.
 */
export function otherTypesMessage(
  query: ListingQuery,
  tabs: { sale: number; rent: number; sold: number | null } | null | undefined,
): OtherTypesMessage | null {
  const transaction = query.transaction ?? "sale";
  const typed = query.search?.trim();
  if (!tabs || !typed || !isMlsTransaction(transaction)) return null;
  if (transaction !== "all" && (tabs[transaction as Tab] ?? 0) > 0) return null;
  const found = TABS.filter((tab) => tab !== transaction && (tabs[tab] ?? 0) > 0);
  if (!found.length) return null;

  const links = found.map((tab) => ({
    label: `See it under ${LABEL[tab]}`,
    href: buildListingHref(lookup(query, tab)),
  }));
  const here = transaction === "all" ? "for sale or rent" : STATE[transaction as Tab];

  if (MLS_NUMBER.test(typed)) {
    return {
      title: `This home is ${found.map((tab) => STATE[tab]).join(" and ")}, not ${here}`,
      description: `We have MLS® ${typed.toUpperCase()}, but it is listed under ${found.map((tab) => LABEL[tab]).join(" and ")}.`,
      links,
    };
  }
  const counts = found.map((tab) => `${(tabs[tab] ?? 0).toLocaleString("en-CA")} under ${LABEL[tab]}`);
  const many = found.reduce((sum, tab) => sum + (tabs[tab] ?? 0), 0) > 1;
  return {
    title: `No homes ${here} match “${typed}”`,
    description: `We do have ${many ? "matches" : "a match"} in another category: ${counts.join(" and ")}.`,
    links: many ? links.map((link, i) => ({ ...link, label: `See ${LABEL[found[i]]}` })) : links,
  };
}
