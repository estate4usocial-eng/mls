import { NextResponse } from "next/server";
import { errorResponse, guard, isGuardFailure } from "@/app/api/studio/_guard";
import { restoreStudioUser } from "@/lib/api/studioUsers";

/**
 * POST /api/studio/users/<id>/restore — undo an archive: they can sign in
 * again, their listings return and alerts resume. Needs customers.delete.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await guard();
  if (isGuardFailure(session)) return session;
  const id = Number.parseInt((await params).id, 10);
  if (!Number.isFinite(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid user." }, { status: 400 });
  }
  try {
    await restoreStudioUser(session.token, id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error, "Could not restore this account.");
  }
}
