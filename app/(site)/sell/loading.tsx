import { SellPageClient } from "@/components/sell/SellPageClient";

/**
 * /sell has almost nothing to wait for (only the Studio reviews). The root
 * layout is dynamic (session), so navigation still pauses on this boundary —
 * render the real page here instead of a generic form skeleton; the reviews
 * band appears once the page itself arrives.
 */
export default function SellLoading() {
  return <SellPageClient testimonials={{ eyebrow: "", heading: "", items: [] }} />;
}
