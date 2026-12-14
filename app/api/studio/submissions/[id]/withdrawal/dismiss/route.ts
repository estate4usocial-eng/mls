import { NextResponse } from "next/server";
import { errorResponse, guardStaff, isGuardFailure } from "@/app/api/studio/_guard";
import { dismissWithdrawal } from "@/lib/api/studioAdmin";

/** POST /api/studio/submissions/<id>/withdrawal/dismiss: keep the listing live and clear the owner's request. */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await guardStaff();
  if (isGuardFailure(session)) return session;
  const id = Number.parseInt((await params).id, 10);
  if (!Number.isFinite(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid submission." }, { status: 400 });
  }
  try {
    const submission = await dismissWithdrawal(session.token, id);
    return NextResponse.json({ submission });
  } catch (error) {
    return errorResponse(error, "Could not dismiss the withdrawal request.");
  }
}
