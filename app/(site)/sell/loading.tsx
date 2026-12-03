import { SellPageClient } from "@/components/sell/SellPageClient";

/**
 * /sell is a static client page with no data to wait for. The root layout is
 * dynamic (session), so navigation still pauses on this boundary — render the
 * real page here instead of a generic form skeleton that doesn't match it.
 */
export default function SellLoading() {
  return <SellPageClient />;
}
