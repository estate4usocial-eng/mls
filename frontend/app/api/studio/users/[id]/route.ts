import { NextResponse } from "next/server";
import { errorResponse, guardStaff, isGuardFailure } from "@/app/api/studio/_guard";
import { deleteStudioUser } from "@/lib/api/studioUsers";

/**
 * DELETE /api/studio/users/<id> — erase an account now.
 * Body: `{ transferTo?: number, confirmEmail?: string }`: who receives their
 * listings, and (team accounts) their email typed out. The backend decides who
 * may delete whom and records every deletion.
 */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await guardStaff();
  if (isGuardFailure(session)) return session;
  const id = Number.parseInt((await params).id, 10);
  if (!Number.isFinite(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid user." }, { status: 400 });
  }
  const body = (await request.json().catch(() => null)) as { transferTo?: unknown; confirmEmail?: unknown } | null;
  const transferTo = typeof body?.transferTo === "number" && body.transferTo > 0 ? body.transferTo : null;
  const confirmEmail = typeof body?.confirmEmail === "string" ? body.confirmEmail.trim() : "";
  try {
    const result = await deleteStudioUser(session.token, id, { transferTo, confirmEmail });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return errorResponse(error, "Could not delete this account.");
  }
}
