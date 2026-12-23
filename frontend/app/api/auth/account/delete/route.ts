import { NextResponse } from "next/server";
import { apiFetch, ApiError } from "@/lib/api/client";
import { clearSessionCookies, requireAccessToken } from "@/lib/auth/session";

/**
 * POST /api/auth/account/delete — close the signed-in account
 * (backend `account/delete/`). Body: `{ confirm: "<account email>" }`.
 *
 * The backend switches the account off at once and erases it 30 days later;
 * signing in again before then restores it. Its tokens stop working right
 * away, so the session cookies are cleared here as well.
 */
export async function POST(request: Request) {
  const token = await requireAccessToken();
  if (!token) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  let body: { confirm?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (typeof body.confirm !== "string" || !body.confirm.trim()) {
    return NextResponse.json({ error: "Type your account email to confirm." }, { status: 400 });
  }

  try {
    const result = await apiFetch<{ detail?: string; purge_after?: string }>(
      "/api/auth/account/delete/",
      { method: "POST", token, body: { confirm: body.confirm } },
    );
    await clearSessionCookies();
    return NextResponse.json({
      detail: result?.detail ?? "Your account has been closed.",
      purgeAfter: result?.purge_after ?? null,
    });
  } catch (error) {
    if (error instanceof ApiError) {
      const payload = error.payload as { confirm?: unknown } | null;
      const confirmError = Array.isArray(payload?.confirm) ? payload.confirm.join(" ") : null;
      return NextResponse.json(
        { error: confirmError || error.message },
        { status: error.status || 500 },
      );
    }
    return NextResponse.json({ error: "Could not delete your account." }, { status: 500 });
  }
}
