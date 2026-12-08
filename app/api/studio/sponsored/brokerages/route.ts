import { NextResponse } from "next/server";
import { guardStaff, isGuardFailure } from "@/app/api/studio/_guard";
import { siteError } from "@/app/api/studio/site/_shared";
import { apiFetch } from "@/lib/api/client";

/** GET /api/studio/sponsored/brokerages?q= — brokerage names with active listing counts. */
export async function GET(request: Request) {
  const session = await guardStaff();
  if (isGuardFailure(session)) return session;
  const q = new URL(request.url).searchParams.get("q")?.slice(0, 80) ?? "";
  try {
    return NextResponse.json(
      await apiFetch("/api/home/studio/sponsored/brokerages/", { token: session.token, params: { q } }),
    );
  } catch (error) {
    return siteError(error, "Could not search brokerages.");
  }
}
