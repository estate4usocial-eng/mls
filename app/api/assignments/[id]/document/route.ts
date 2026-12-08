import { NextResponse } from "next/server";
import { API_BASE_URL, ApiError } from "@/lib/api/client";
import { requestAssignmentDocuments, type AssignmentDocumentType } from "@/lib/api/assignments";
import { requireAccessToken } from "@/lib/auth/session";

const TYPES: readonly AssignmentDocumentType[] = ["floor_plan", "features_finishes", "site_plan"];

/** Media stored on the API host: point the browser at the public API base. */
function toPublicUrl(url: string): string {
  const publicBase = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "");
  if (!publicBase || publicBase === API_BASE_URL || !url.startsWith(`${API_BASE_URL}/`)) return url;
  return `${publicBase}${url.slice(API_BASE_URL.length)}`;
}

/**
 * POST /api/assignments/<id>/document {type} — releases an assignment's
 * floor plans, features & finishes or site plan, like pre-con documents.
 * Response: {files: [{name, url}]}. Backend 403 (phone not verified) and 404
 * messages are passed through for the page to show.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const token = await requireAccessToken();
  if (!token) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const raw = (await params).id;
  const id = /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isSafeInteger(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid listing." }, { status: 400 });
  }

  let body: { type?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const type = TYPES.find((candidate) => candidate === body.type);
  if (!type) return NextResponse.json({ error: "Unknown document type." }, { status: 400 });

  try {
    const files = await requestAssignmentDocuments(token, id, type);
    return NextResponse.json({ files: files.map((file) => ({ ...file, url: toPublicUrl(file.url) })) });
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 500 });
    }
    return NextResponse.json({ error: "Could not open the document." }, { status: 500 });
  }
}
