import { NextResponse } from "next/server";
import { getNews } from "@/lib/api/homeForms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Merged Daily News feed for the homepage strip and /news.
 * Runs on the server so live RSS can refresh without browser CORS limits.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const raw = Number.parseInt(searchParams.get("limit") || "4", 10);
  const limit = Number.isFinite(raw) ? raw : 4;
  const results = (await getNews(limit)) ?? [];
  return NextResponse.json(
    { results },
    {
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=900",
      },
    },
  );
}
