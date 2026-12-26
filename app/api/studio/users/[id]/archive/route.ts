import { NextResponse } from "next/server";
import { errorResponse, guard, isGuardFailure } from "@/app/api/studio/_guard";
import { archiveStudioUser } from "@/lib/api/studioUsers";

/**
 * POST /api/studio/users/<id>/archive — archive an account: they can't sign
 * in, their listings are hidden and alerts stop; nothing is erased. Needs
 * customers.delete; the backend applies the refusals (yourself, team accounts
 * for non-Owners, the last Owner) and audits it.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await guard();
  if (isGuardFailure(session)) return session;
  const id = Number.parseInt((await params).id, 10);
  if (!Number.isFinite(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid user." }, { status: 400 });
  }
  try {
    const result = await archiveStudioUser(session.token, id);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return errorResponse(error, "Could not archive this account.");
  }
}
