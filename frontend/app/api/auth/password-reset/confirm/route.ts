import { NextResponse } from "next/server";
import { apiFetch, ApiError } from "@/lib/api/client";

/**
 * POST /api/auth/password-reset/confirm — sets a new password from the link in
 * the "Forgot password?" email (backend `password-reset/confirm/`).
 *
 * A dead link is reported as `expired: true` so the page can offer a new one;
 * a weak password comes back as `fieldErrors.password`.
 */

function firstMessage(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.filter((v) => typeof v === "string").join(" ") || null;
  return null;
}

export async function POST(request: Request) {
  let body: { token?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const token = typeof body.token === "string" ? body.token.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!token) {
    return NextResponse.json(
      { error: "This reset link is invalid or has expired.", expired: true },
      { status: 400 },
    );
  }
  if (!password) {
    return NextResponse.json(
      { error: "Choose a new password.", fieldErrors: { password: "Choose a new password." } },
      { status: 400 },
    );
  }

  try {
    const result = await apiFetch<{ detail?: string }>("/api/auth/password-reset/confirm/", {
      method: "POST",
      body: { token, password },
    });
    return NextResponse.json({ detail: result?.detail ?? "Your password has been reset. You can now sign in." });
  } catch (error) {
    if (error instanceof ApiError && error.status === 400) {
      const payload = (error.payload ?? {}) as Record<string, unknown>;
      const passwordError = firstMessage(payload.password) ?? firstMessage(payload.new_password);
      if (passwordError) {
        return NextResponse.json(
          { error: passwordError, fieldErrors: { password: passwordError } },
          { status: 400 },
        );
      }
      return NextResponse.json(
        {
          error: firstMessage(payload.detail) ?? "This reset link is invalid or has expired. Please request a new one.",
          expired: true,
        },
        { status: 400 },
      );
    }
    return NextResponse.json(
      { error: "We couldn't reset your password right now. Please try again shortly." },
      { status: 502 },
    );
  }
}
