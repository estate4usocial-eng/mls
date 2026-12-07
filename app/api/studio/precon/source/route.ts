import { NextResponse } from "next/server";
import { errorResponse, guardStaff, isGuardFailure } from "@/app/api/studio/_guard";
import { listPreconSource } from "@/lib/api/preconSource";

/** GET /api/studio/precon/source[?refresh=1] — projects on the client's website. */
export async function GET(request: Request) {
  const session = await guardStaff();
  if (isGuardFailure(session)) return session;
  const refresh = new URL(request.url).searchParams.get("refresh") === "1";
  try {
    return NextResponse.json({ items: await listPreconSource(session.token, refresh) });
  } catch (error) {
    return errorResponse(error, "Could not read projects from the website.");
  }
}
