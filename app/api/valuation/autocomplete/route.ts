import { NextResponse } from "next/server";
import { mergeSuggestions, searchOntarioAddresses } from "@/lib/api/addressSearch";
import { autocompleteAddress } from "@/lib/api/valuation";

/**
 * GET /api/valuation/autocomplete?q= — address suggestions for the wizard:
 * our listings, plus any other Ontario address. Either source alone is enough
 * to answer; only when both fail is it an error.
 */
export async function GET(request: Request) {
  const q = (new URL(request.url).searchParams.get("q") ?? "").slice(0, 200);
  const [listings, places] = await Promise.allSettled([
    autocompleteAddress(q, { cache: "no-store", timeoutMs: 6_000 }),
    searchOntarioAddresses(q),
  ]);
  if (listings.status === "rejected" && (places.status === "rejected" || places.value.length === 0)) {
    return NextResponse.json({ error: "Address search is unavailable." }, { status: 502 });
  }
  return NextResponse.json(
    mergeSuggestions(
      listings.status === "fulfilled" ? listings.value : [],
      places.status === "fulfilled" ? places.value : [],
    ),
  );
}
