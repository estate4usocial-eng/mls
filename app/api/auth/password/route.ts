import { NextResponse } from "next/server";
import { apiFetch, ApiError } from "@/lib/api/client";
import { requireAccessToken } from "@/lib/auth/session";

/**
 * POST /api/auth/password — change the signed-in user's password
 * (backend `password/change/`).
 *
 * `currentPassword` is required unless the account has never had a password
 * (Google / Facebook sign-up). Field errors come back as `fieldErrors`, keyed
 * `currentPassword` / `newPassword`, so the form can show them in place.
 */

const FIELD_KEYS: Record<string, string> = {
  current_password: "currentPassword",
  new_password: "newPassword",
};

function fieldErrorsFrom(payload: unknown): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!payload || typeof payload !== "object") return errors;
  for (const [key, value] of Object.entries(payload as Record<string, unknown>)) {
    const field = FIELD_KEYS[key];
    if (!field) continue;
    const message = Array.isArray(value) ? value.filter((v) => typeof v === "string").join(" ") : value;
    if (typeof message === "string" && message) errors[field] = message;
  }
  return errors;
}

export async function POST(request: Request) {
  const token = await requireAccessToken();
  if (!token) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  let body: { currentPassword?: unknown; newPassword?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (typeof body.newPassword !== "string" || !body.newPassword) {
    return NextResponse.json(
      { error: "Enter a new password.", fieldErrors: { newPassword: "Enter a new password." } },
      { status: 400 },
    );
  }

  try {
    const result = await apiFetch<{ detail?: string }>("/api/auth/password/change/", {
      method: "POST",
      token,
      body: {
        current_password: typeof body.currentPassword === "string" ? body.currentPassword : "",
        new_password: body.newPassword,
      },
    });
    return NextResponse.json({ detail: result?.detail ?? "Your password has been changed." });
  } catch (error) {
    if (error instanceof ApiError) {
      const fieldErrors = fieldErrorsFrom(error.payload);
      const message = Object.values(fieldErrors)[0] ?? error.message;
      return NextResponse.json({ error: message, fieldErrors }, { status: error.status || 500 });
    }
    return NextResponse.json({ error: "Could not change your password." }, { status: 500 });
  }
}
