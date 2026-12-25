// Server-only: imports lib/auth/signIn, which depends on `next/headers`.
import { apiFetch } from "@/lib/api/client";
import type { MfaChallenge } from "@/lib/auth/mfa";
import { toSignInOutcome, type SignInOutcome } from "@/lib/auth/signIn";
import type { BackendTokenPair } from "@/lib/types/backend";

export type SocialProvider = "google" | "facebook";

/**
 * Exchanges a provider credential with mls-v2 and starts a session.
 *
 * Shared by `POST /api/auth/social` (Google popup) and the Facebook redirect
 * callback so both land the JWT pair in the same httpOnly cookies and resolve
 * the user through the same `mapUser` that `/api/auth/me` uses — the rest of the
 * app never learns which route signed someone in.
 *
 * A staff account gets `{kind: "mfa"}` instead, with no cookies set: the
 * session starts only after two-step verification (see lib/auth/signIn.ts).
 *
 * Throws `ApiError` from the backend unchanged; callers decide whether that
 * becomes JSON or a redirect.
 */
export async function completeSocialSignIn(
  provider: SocialProvider,
  payload: Record<string, string | undefined>,
  headers?: Record<string, string>,
): Promise<SignInOutcome> {
  const answer = await apiFetch<BackendTokenPair | MfaChallenge>(`/api/auth/${provider}/`, {
    method: "POST",
    body: payload,
    headers,
  });
  return toSignInOutcome(answer);
}
