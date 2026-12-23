import { NextResponse } from "next/server";
import { getNews } from "@/lib/api/homeForms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Studio-curated Daily News for the homepage strip and /news. */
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
