"use client";

import { useEffect, useRef } from "react";
import { creaListingId, reportCreaView } from "@/lib/legal/creaAnalytics";
import { browserSessionKey } from "@/lib/activity/client";

/**
 * Records a listing view.
 *
 * Fires two beacons on mount:
 *  - `listing-views/`      → popularity counts (anonymous, session-scoped)
 *  - `watched/history/add/` → "Recently Viewed" (signed-in only; the route
 *    no-ops for anonymous visitors)
 *
 * Renders nothing. All failures are swallowed: telemetry must never degrade the
 * page or surface an error to the reader.
 */
export function ViewTracker({
  listingKey,
  creaDestinationId,
  realtorUrl,
  snapshot,
}: {
  listingKey: string;
  /** Our CREA DDF® feed's id; set for DDF listings, whose views CREA counts. */
  creaDestinationId?: string;
  /** The listing on REALTOR.ca, which carries its DDF® id. */
  realtorUrl?: string | null;
  snapshot?: Record<string, unknown>;
}) {
  const sent = useRef<string | null>(null);

  useEffect(() => {
    if (sent.current === listingKey) return;
    sent.current = listingKey;

    if (creaDestinationId) reportCreaView(creaListingId(realtorUrl) ?? listingKey, creaDestinationId);

    const sessionKey = browserSessionKey();

    const post = (url: string, body: unknown) =>
      fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        keepalive: true,
      }).catch(() => {});

    void post("/api/listing-view", {
      listing_key: listingKey,
      session_key: sessionKey,
    });
    void post("/api/watched/history", {
      property_key: listingKey,
      snapshot: snapshot ?? {},
    });
  }, [listingKey, creaDestinationId, realtorUrl, snapshot]);

  return null;
}
