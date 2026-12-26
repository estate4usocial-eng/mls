import { NextResponse } from "next/server";
import { errorResponse, guard, isGuardFailure } from "@/app/api/studio/_guard";
import { deleteStudioUser } from "@/lib/api/studioUsers";

/**
 * DELETE /api/studio/users/<id> — permanently erase an account now (active or
 * archived). Body: `{ transferTo?: number, confirmEmail?: string }`: who
 * receives their listings, and (team accounts) their email typed out.
 *
 * Needs customers.permanent_delete plus step-up re-authentication: the
 * browser's `X-Reauth-Token` is forwarded, and a 403 `reauth_required` passes
 * back (inside `fields`) so the client can ask the person to confirm and
 * retry. The backend decides who may delete whom and records every deletion.
 */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await guard();
  if (isGuardFailure(session)) return session;
  const id = Number.parseInt((await params).id, 10);
  if (!Number.isFinite(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid user." }, { status: 400 });
  }
  const body = (await request.json().catch(() => null)) as { transferTo?: unknown; confirmEmail?: unknown } | null;
  const transferTo = typeof body?.transferTo === "number" && body.transferTo > 0 ? body.transferTo : null;
  const confirmEmail = typeof body?.confirmEmail === "string" ? body.confirmEmail.trim() : "";
  const reauthToken = request.headers.get("x-reauth-token")?.trim().slice(0, 2048) || null;
  try {
    const result = await deleteStudioUser(session.token, id, { transferTo, confirmEmail, reauthToken });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return errorResponse(error, "Could not delete this account.");
  }
}
