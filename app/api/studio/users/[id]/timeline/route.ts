import { NextResponse } from "next/server";
import { errorResponse, guardStaff, isGuardFailure } from "@/app/api/studio/_guard";
import { getStudioUserTimeline } from "@/lib/api/studioUsers";

/** GET /api/studio/users/<id>/timeline?before=&kind= — one page of a user's events (Load more). */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await guardStaff();
  if (isGuardFailure(session)) return session;
  const id = Number.parseInt((await params).id, 10);
  if (!Number.isFinite(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid user." }, { status: 400 });
  }
  const search = new URL(request.url).searchParams;
  try {
    const page = await getStudioUserTimeline(session.token, id, {
      before: search.get("before") || undefined,
      kind: search.get("kind") || undefined,
    });
    return NextResponse.json(page, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return errorResponse(error, "Could not load more activity.");
  }
}
