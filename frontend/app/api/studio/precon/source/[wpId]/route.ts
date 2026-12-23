import { NextResponse } from "next/server";
import { errorResponse, guardStaff, isGuardFailure } from "@/app/api/studio/_guard";
import { getPreconSource } from "@/lib/api/preconSource";

type Params = { params: Promise<{ wpId: string }> };

/** GET /api/studio/precon/source/<wpId> — one website project as an editor payload. */
export async function GET(request: Request, { params }: Params) {
  const session = await guardStaff();
  if (isGuardFailure(session)) return session;
  const wpId = Number.parseInt((await params).wpId, 10);
  if (!Number.isFinite(wpId) || wpId <= 0) {
    return NextResponse.json({ error: "Invalid project." }, { status: 400 });
  }
  const refresh = new URL(request.url).searchParams.get("refresh") === "1";
  try {
    return NextResponse.json({ project: await getPreconSource(session.token, wpId, refresh) });
  } catch (error) {
    return errorResponse(error, "Could not read that project from the website.");
  }
}
