import type { ListingTransaction } from "@/lib/types/domain";

/**
 * Search box copy per inventory. Pre-construction projects and assignments
 * have no MLS® number; they are found by the HA / HAA number on their card.
 */
export function searchCopy(transaction: ListingTransaction): { label: string; placeholder: string } {
  if (transaction === "precon") {
    return {
      label: "Search by address, city, project or precon number, for example HA101",
      placeholder: "Address, city, project or precon number (HA101)",
    };
  }
  if (transaction === "assignment") {
    return {
      label: "Search by address, city, project or assignment number, for example HAA101",
      placeholder: "Address, city, project or assignment number (HAA101)",
    };
  }
  return {
    label: "Search by address, city, postal code or MLS® number",
    placeholder: "Address, city, postal or MLS®…",
  };
}
