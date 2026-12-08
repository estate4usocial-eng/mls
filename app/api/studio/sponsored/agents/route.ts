import { NextResponse } from "next/server";
import { guardStaff, isGuardFailure } from "@/app/api/studio/_guard";
import { siteError } from "@/app/api/studio/site/_shared";
import { apiFetch } from "@/lib/api/client";

/** GET /api/studio/sponsored/agents?q=&brokerage= — agents with active listings. */
export async function GET(request: Request) {
  const session = await guardStaff();
  if (isGuardFailure(session)) return session;
  const params = new URL(request.url).searchParams;
  const q = params.get("q")?.slice(0, 80) ?? "";
  const brokerage = params.get("brokerage")?.slice(0, 200) ?? "";
  try {
    return NextResponse.json(
      await apiFetch("/api/home/studio/sponsored/agents/", { token: session.token, params: { q, brokerage } }),
    );
  } catch (error) {
    return siteError(error, "Could not search agents.");
  }
}
