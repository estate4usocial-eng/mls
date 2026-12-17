import { NextResponse } from "next/server";
import { errorResponse, guardStaff, isGuardFailure } from "@/app/api/studio/_guard";
import { deleteStudioUser } from "@/lib/api/studioUsers";

/** DELETE /api/studio/users/<id> — erase a member's account and their saved data. */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await guardStaff();
  if (isGuardFailure(session)) return session;
  const id = Number.parseInt((await params).id, 10);
  if (!Number.isFinite(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid user." }, { status: 400 });
  }
  try {
    await deleteStudioUser(session.token, id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error, "Could not delete this account.");
  }
}
