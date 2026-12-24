import { NextResponse } from "next/server";
import { API_BASE_URL } from "@/lib/api/client";
import { fetchViewableDocument } from "@/lib/documents/fetchDocument";

/**
 * GET /api/documents/view?src=<url>: a PDF or image for the site's read-only
 * document viewer (components/documents).
 *
 * Documents live on several hosts (Cloud Storage, the API's signed proxy,
 * developers' own sites), and the viewer draws PDFs with pdf.js, which needs
 * the bytes from this origin. So the file is fetched here and passed on
 * "inline" with no file name. What may be fetched, and what is passed on, is
 * decided in lib/documents/fetchDocument.ts (PDFs and images only, no private
 * addresses).
 */

export const runtime = "nodejs";

/** Our own API may sit on a private address in development; it is trusted. */
const TRUSTED_ORIGINS = [API_BASE_URL, process.env.NEXT_PUBLIC_API_BASE_URL].flatMap((value) => {
  try {
    return value ? [new URL(value).origin] : [];
  } catch {
    return [];
  }
});

export async function GET(request: Request) {
  const src = new URL(request.url).searchParams.get("src") ?? "";
  const result = await fetchViewableDocument(src, { trustedOrigins: TRUSTED_ORIGINS });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });

  return new NextResponse(result.bytes as unknown as BodyInit, {
    headers: {
      "Content-Type": result.type,
      "Content-Disposition": "inline",
      "Content-Length": String(result.bytes.byteLength),
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "X-Robots-Tag": "noindex",
    },
  });
}
