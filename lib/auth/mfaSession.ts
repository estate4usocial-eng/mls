// Server-only: uses `next/headers`. Imported by Route Handlers only.
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ApiError } from "@/lib/api/client";
import { apiErrorCode } from "@/lib/auth/errorCodes";

/**
 * Server half of two-step sign-in (RBAC Phase 2).
 *
 * The browser normally holds the `mfa_token` the first sign-in step returned
 * and sends it with the code. The Facebook redirect flow can't hand a token to
 * page script without putting it in the URL, so there it waits in this
 * httpOnly cookie, scoped to the MFA routes and gone after 10 minutes (the
 * token's own lifetime). The MFA routes take the body's token first, then
 * this cookie.
 */

export const MFA_COOKIE = "ha_mfa";
const MFA_COOKIE_PATH = "/api/auth/mfa";
const MFA_COOKIE_MAX_AGE = 60 * 10;

const mfaCookieOptions = (maxAge: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: MFA_COOKIE_PATH,
  maxAge,
});

/** Parks the challenge token on a redirect response (the Facebook callback). */
export function setMfaCookie(response: NextResponse, token: string) {
  response.cookies.set(MFA_COOKIE, token, mfaCookieOptions(MFA_COOKIE_MAX_AGE));
}

/** Drops the parked token once the session has started. */
export async function clearMfaCookie() {
  const store = await cookies();
  if (store.has(MFA_COOKIE)) store.set(MFA_COOKIE, "", mfaCookieOptions(0));
}

/** The challenge token: the one the browser sent, else the parked cookie. */
export async function resolveMfaToken(fromBody: unknown): Promise<string | null> {
  if (typeof fromBody === "string" && fromBody.trim()) return fromBody.trim().slice(0, 2048);
  const store = await cookies();
  const parked = store.get(MFA_COOKIE)?.value?.trim();
  return parked ? parked : null;
}

/** The JSON body of an MFA request, or null when it isn't an object. */
export async function readJsonBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json();
    return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** 400 for a second step with no challenge to answer (expired cookie, direct call). */
export function missingChallenge() {
  return NextResponse.json(
    { error: "Your sign-in has expired. Please sign in again.", code: "mfa_token_missing" },
    { status: 400 },
  );
}

/**
 * Backend failures as `{error, code}` with the backend's status. `error` is the
 * backend's own `detail` (wrong code, too many attempts, expired sign-in), so
 * the dialog shows its words, lockouts included.
 */
export function mfaErrorResponse(error: unknown, fallback: string) {
  if (error instanceof ApiError) {
    // Network failures (status 0) and backend crashes both read as 502 here.
    const status = error.status >= 400 && error.status < 500 ? error.status : 502;
    return NextResponse.json({ error: error.message || fallback, code: apiErrorCode(error.payload) }, { status });
  }
  return NextResponse.json({ error: fallback }, { status: 500 });
}
