import { NextResponse } from "next/server";
import { fileTypeOf, getResource } from "@/lib/api/resources";

/**
 * GET /api/resources/<slug>/file: a guide's PDF or image, for the page's
 * read-only viewer.
 *
 * The page never prints the file's storage address, so there is no plain
 * link to save. Sent "inline" with no file name, and only for files the page
 * shows itself. This keeps casual saving off the page; it cannot stop a
 * determined visitor, since whatever a browser shows it has downloaded.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const resource = await getResource(slug);
  if (!resource || resource.kind === "link" || !resource.fileUrl) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  const type = fileTypeOf(resource);
  if (type !== "pdf" && type !== "image") {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  const upstream = await fetch(resource.fileUrl, { next: { revalidate: 300 } }).catch(() => null);
  if (!upstream?.ok || !upstream.body) {
    return NextResponse.json({ error: "The file could not be loaded." }, { status: 502 });
  }
  const contentType =
    type === "pdf" ? "application/pdf" : upstream.headers.get("content-type") || "application/octet-stream";
  return new NextResponse(upstream.body, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": "inline",
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
