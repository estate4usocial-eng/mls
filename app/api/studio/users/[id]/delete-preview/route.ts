import { NextResponse } from "next/server";
import { errorResponse, guard, isGuardFailure } from "@/app/api/studio/_guard";
import { getDeletionPreview } from "@/lib/api/studioUsers";

/**
 * GET /api/studio/users/<id>/delete-preview — what archiving or permanently
 * deleting this account would do, and whether this viewer may (with reasons).
 * The users list's row menu loads it when an action is picked.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await guard();
  if (isGuardFailure(session)) return session;
  const id = Number.parseInt((await params).id, 10);
  if (!Number.isFinite(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid user." }, { status: 400 });
  }
  try {
    return NextResponse.json(await getDeletionPreview(session.token, id), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return errorResponse(error, "Could not load this account.");
  }
}
