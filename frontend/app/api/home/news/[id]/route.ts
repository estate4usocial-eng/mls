import { NextResponse } from "next/server";
import { getNewsArticle } from "@/lib/api/homeForms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** One Studio-curated Daily News article. */
export async function GET(_request: Request, { params }: Params) {
  const { id } = await params;
  const article = await getNewsArticle(decodeURIComponent(id));
  if (!article) {
    return NextResponse.json({ error: "Article not found." }, { status: 404 });
  }
  return NextResponse.json(article, {
    headers: {
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=900",
    },
  });
}
