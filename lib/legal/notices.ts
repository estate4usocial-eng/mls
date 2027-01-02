/**
 * Wording the boards require beside their listing data. CREA DDF® Policy and
 * Rules (June 2026) s. 6, TRREB / PropTx VOW rules 22 and 31. The quoted CREA
 * texts are verbatim: do not reword them.
 */

export const CREA_TRADEMARKS =
  "REALTOR®, REALTORS®, and the REALTOR® logo are certification marks that are owned by REALTOR® Canada Inc. and licensed exclusively to The Canadian Real Estate Association (CREA). These certification marks identify real estate professionals who are members of CREA and who must abide by CREA’s By-Laws, Rules, and the REALTOR® Code. The MLS® trademark and the MLS® logo are owned by CREA and identify the quality of services provided by real estate professionals who are members of CREA.";

export const CREA_ACCURACY =
  "The information contained on this site is based in whole or in part on information that is provided by members of The Canadian Real Estate Association (CREA), who are responsible for its accuracy. REALTOR.ca Canada Inc. reproduces and distributes this information as a service for its members and neither CREA nor REALTOR.ca Canada Inc. assumes responsibility for its accuracy.";

export const CREA_COPYRIGHT =
  "The listing content on this website is protected by copyright and other laws, and is intended solely for the private, non-commercial use by individuals. Any other reproduction, distribution or use of the content, in whole or in part, is specifically forbidden. The prohibited uses include commercial use, “screen scraping”, “database scraping”, and any other activity intended to collect, store, reorganize or manipulate data on the pages produced by or displayed on this website.";

export const CREA_OPERATOR =
  "This website is operated by a salesperson and a brokerage who are members of The Canadian Real Estate Association.";

export const TRREB_BONA_FIDE =
  "The information provided herein must only be used by consumers that have a bona fide interest in the purchase, sale or lease of real estate and may not be used for any commercial purpose or any other purpose.";

export const TRREB_ACCURACY =
  "Information is deemed reliable but is not guaranteed accurate by PropTx or the Toronto Regional Real Estate Board (TRREB).";

/** Rule 31: PropTx / TRREB ownership of the listings they supply. */
export function trrebCopyright(year = new Date().getFullYear()): string {
  return `Listing information from PropTx MLS® and TRREB is © ${year} PropTx Innovations Inc. and the Toronto Regional Real Estate Board. All rights reserved.`;
}

export const REALTOR_BADGE = {
  src: "https://www.realtor.ca/images/en-ca/powered_by_realtor.svg",
  alt: "Powered by: REALTOR.ca",
};

/** DDF ListingURL arrives without a scheme ("www.realtor.ca/real-estate/…"). */
export function realtorListingUrl(value: unknown): string | null {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    return /(^|\.)realtor\.ca$/i.test(url.hostname) ? url.href.replace(/^http:/, "https:") : null;
  } catch {
    return null;
  }
}
