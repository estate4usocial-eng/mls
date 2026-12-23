import { NextResponse } from "next/server";
import { apiFetch, ApiError } from "@/lib/api/client";

/**
 * POST /api/auth/password-reset — "Forgot password?": emails a reset link
 * (backend `password-reset/`).
 *
 * The backend answers the same way whether or not the address has an account,
 * and so do we: the reply never tells a visitor who is registered.
 */

const GENERIC = "If an account exists for that email, we've sent a link to reset your password.";

export async function POST(request: Request) {
  let body: { email?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const email = typeof body.email === "string" ? body.email.trim() : "";
  if (!email) {
    return NextResponse.json({ error: "Enter your email." }, { status: 400 });
  }

  try {
    await apiFetch("/api/auth/password-reset/", { method: "POST", body: { email } });
    return NextResponse.json({ detail: GENERIC });
  } catch (error) {
    if (error instanceof ApiError && error.status === 400) {
      return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    }
    return NextResponse.json(
      { error: "We couldn't send the email right now. Please try again shortly." },
      { status: 502 },
    );
  }
}
