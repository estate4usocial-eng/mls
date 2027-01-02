import { NextResponse } from "next/server";
import { apiFetch, ApiError } from "@/lib/api/client";
import { mapUser } from "@/lib/api/mappers";
import { requireAccessToken } from "@/lib/auth/session";
import type { BackendUserProfile } from "@/lib/types/backend";

/**
 * POST /api/auth/terms — records that the signed-in person agrees to the Terms
 * of Use (or, every 90 days, confirms their interest). Sold data needs both
 * boxes; the backend checks them again.
 */
export async function POST(request: Request) {
  const token = await requireAccessToken();
  if (!token) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { agree?: unknown; bonaFide?: unknown } | null;
  try {
    const data = await apiFetch<{ user: BackendUserProfile }>("/api/auth/terms/accept/", {
      method: "POST",
      token,
      body: { agree: body?.agree === true, bona_fide: body?.bonaFide === true },
    });
    return NextResponse.json({ user: mapUser(data.user) });
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 500 });
    }
    return NextResponse.json({ error: "Could not save your agreement." }, { status: 500 });
  }
}
