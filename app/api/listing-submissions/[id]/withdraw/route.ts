import { NextResponse } from "next/server";
import { withdrawSubmission } from "@/lib/api/listingSubmissions";
import { invalidId, parseId, submissionError, tokenOr401 } from "../../_shared";

/**
 * POST /api/listing-submissions/<id>/withdraw: withdraw a draft, or ask our
 * team to take a submitted / live listing down. Body: optional `{reason}`.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const token = await tokenOr401();
  if (token instanceof NextResponse) return token;
  const id = parseId((await params).id);
  if (!id) return invalidId();

  // The body is optional; an empty or malformed one just means "no reason".
  const body = (await request.json().catch(() => null)) as { reason?: unknown } | null;
  const reason = typeof body?.reason === "string" ? body.reason.trim().slice(0, 2000) : "";

  try {
    return NextResponse.json(await withdrawSubmission(token, id, reason));
  } catch (error) {
    return submissionError(error, "Could not withdraw your listing.");
  }
}
