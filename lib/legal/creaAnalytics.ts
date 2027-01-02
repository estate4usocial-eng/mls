/**
 * CREA DDF® rules s. 5(c): each view of a DDF listing is reported to CREA.
 * https://analytics.crea.ca: ListingID is the DDF id, DestinationID our feed's
 * registration, and UUID the same for one device.
 */
const ENDPOINT = "https://analytics.crea.ca/LogEvents.svc/LogEvents";
const DEVICE_KEY = "ha_crea_device";

/**
 * The DDF id CREA counts views by. It is the number in the REALTOR.ca link;
 * our own key can be the board number when TRREB sent the home first.
 */
export function creaListingId(realtorUrl: string | null | undefined): string | null {
  return realtorUrl?.match(/\/real-estate\/(\d+)(?:\/|$)/)?.[1] ?? null;
}

export function creaViewUrl(input: {
  listingId: string;
  destinationId: string;
  deviceId: string;
  referrer: string;
}): string | null {
  // Listings that are not from DDF have a board number, not a numeric id.
  if (!/^\d+$/.test(input.listingId) || !/^\d+$/.test(input.destinationId)) return null;
  const params = new URLSearchParams({
    ListingID: input.listingId,
    DestinationID: input.destinationId,
    EventType: "view",
    UUID: `${input.deviceId}-${input.destinationId}`,
    IP: "",
    ReferralURL: input.referrer,
    LanguageId: "1",
  });
  return `${ENDPOINT}?${params}`;
}

function deviceId(): string {
  try {
    const saved = window.localStorage.getItem(DEVICE_KEY);
    if (saved) return saved;
    const made = crypto.randomUUID();
    window.localStorage.setItem(DEVICE_KEY, made);
    return made;
  } catch {
    return crypto.randomUUID();
  }
}

/** Fire and forget: the answer is not needed and a failure never shows. */
export function reportCreaView(listingId: string, destinationId: string): void {
  const url = creaViewUrl({ listingId, destinationId, deviceId: deviceId(), referrer: document.referrer });
  if (url) void fetch(url, { mode: "no-cors", keepalive: true, credentials: "omit" }).catch(() => {});
}
