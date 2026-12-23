import { NextResponse } from "next/server";
import { apiFetch, ApiError } from "@/lib/api/client";
import { mapUser } from "@/lib/api/mappers";
import { requireAccessToken } from "@/lib/auth/session";
import type { BackendUserProfile } from "@/lib/types/backend";

/**
 * GET /api/auth/profile — current user profile.
 * PATCH /api/auth/profile — update name / email / phone (proxies mls-v2 profile/).
 *
 * A new email is held as `pending_email` until the link sent to it is opened;
 * the account keeps its current address and stays signed in meanwhile.
 * Phone changes clear `phone_verified` (the account page changes the number
 * through the SMS code flow instead, so it is verified as it changes).
 */

export async function GET() {
  const token = await requireAccessToken();
  if (!token) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  try {
    const profile = await apiFetch<BackendUserProfile>("/api/auth/profile/", { token });
    return NextResponse.json({ user: mapUser(profile) });
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 500 });
    }
    return NextResponse.json({ error: "Could not load profile." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const token = await requireAccessToken();
  if (!token) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  // Only forward fields the backend profile serializer accepts for write.
  const payload: Record<string, unknown> = {};
  for (const key of ["name", "first_name", "last_name", "email", "phone"] as const) {
    if (key in body && body[key] !== undefined) payload[key] = body[key];
  }

  // Convenience: split a single `name` into first/last for the backend.
  if (typeof payload.name === "string" && !("first_name" in payload)) {
    const parts = payload.name.trim().split(/\s+/, 2);
    payload.first_name = parts[0] ?? "";
    payload.last_name = parts[1] ?? "";
    delete payload.name;
  }

  if (Object.keys(payload).length === 0) {
    return NextResponse.json({ error: "No profile fields to update." }, { status: 400 });
  }

  try {
    const profile = await apiFetch<BackendUserProfile & { email_verification_sent?: boolean }>(
      "/api/auth/profile/",
      { method: "PUT", token, body: payload },
    );

    if (profile.email_verification_sent) {
      const user = mapUser(profile);
      return NextResponse.json({
        user,
        emailVerificationSent: true,
        pendingEmail: user.pendingEmail,
        detail: `We sent a confirmation link to ${user.pendingEmail ?? "your new email"}. Your email changes once you open it.`,
      });
    }

    return NextResponse.json({ user: mapUser(profile) });
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 500 });
    }
    return NextResponse.json({ error: "Could not update profile." }, { status: 500 });
  }
}
