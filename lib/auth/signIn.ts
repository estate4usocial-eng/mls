// Server-only: imports lib/auth/session, which depends on `next/headers`.
import { apiFetch } from "@/lib/api/client";
import { mapUser } from "@/lib/api/mappers";
import { isMfaChallenge, toMfaChallenge, type MfaChallenge } from "@/lib/auth/mfa";
import { setSessionCookies } from "@/lib/auth/session";
import type { BackendTokenPair, BackendUserProfile } from "@/lib/types/backend";
import type { AuthUser } from "@/lib/types/domain";

/**
 * The one place a backend token payload becomes a browser session.
 *
 * Password sign-in, Google / Facebook, and the two-step verification routes
 * all end here, so every path stores the JWT pair in the same httpOnly cookies
 * and resolves the user through the same `mapUser` that `/api/auth/me` uses.
 */

export interface StartedSession {
  user: AuthUser | null;
  /** Signing in to an account closed in the last 30 days restores it. */
  accountRestored: boolean;
}

/** A sign-in answer: a session, or (staff) a request for the second step. */
export type SignInOutcome = ({ kind: "session" } & StartedSession) | { kind: "mfa"; challenge: MfaChallenge };

/** Stores the token pair in the session cookies and resolves the user. */
export async function startSession(tokens: BackendTokenPair): Promise<StartedSession> {
  await setSessionCookies(tokens);
  const accountRestored = Boolean(tokens.account_restored);
  if (tokens.user) return { user: mapUser(tokens.user), accountRestored };

  // The sign-in payload may omit the profile; fetch it so the client has a user.
  try {
    const profile = await apiFetch<BackendUserProfile>("/api/auth/profile/", { token: tokens.access });
    return { user: mapUser(profile), accountRestored };
  } catch {
    return { user: null, accountRestored };
  }
}

/**
 * Staff accounts answer the first sign-in step with `{mfa_required, mfa_token,
 * enrolled, email}` and no tokens (RBAC Phase 2). That is handed back as-is and
 * NO cookie is set: the session only starts once the second step succeeds.
 */
export async function toSignInOutcome(payload: BackendTokenPair | MfaChallenge): Promise<SignInOutcome> {
  if (isMfaChallenge(payload)) return { kind: "mfa", challenge: toMfaChallenge(payload) };
  return { kind: "session", ...(await startSession(payload as BackendTokenPair)) };
}

/**
 * The visitor's address and browser, forwarded on sign-in calls so the
 * backend's login history and audit log record the person, not this server.
 * The backend reads `X-Forwarded-For` (first entry) the same way it does for
 * every proxied Studio call.
 */
export function clientHeaders(request: Request): Record<string, string> {
  const headers: Record<string, string> = {};
  const forwarded = request.headers.get("x-forwarded-for");
  const userAgent = request.headers.get("user-agent");
  if (forwarded) headers["X-Forwarded-For"] = forwarded.slice(0, 512);
  if (userAgent) headers["User-Agent"] = userAgent.slice(0, 512);
  return headers;
}
