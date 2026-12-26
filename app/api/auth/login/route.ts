import { NextResponse } from "next/server";
import { apiFetch, ApiError } from "@/lib/api/client";
import { ACCOUNT_ARCHIVED, ACCOUNT_SUSPENDED, apiErrorCode } from "@/lib/auth/errorCodes";
import type { MfaChallenge } from "@/lib/auth/mfa";
import { clientHeaders, toSignInOutcome } from "@/lib/auth/signIn";
import type { BackendTokenPair } from "@/lib/types/backend";

/**
 * POST /api/auth/login
 *
 * Proxies mls-v2 `POST /api/auth/login/` and stores the JWT pair in httpOnly
 * cookies. The backend answers 401 for bad credentials and 403 when the email
 * has not been verified — we pass that distinction through so the UI can offer
 * to resend the verification email.
 *
 * Staff accounts (RBAC Phase 2) answer with `{mfa_required, mfa_token,
 * enrolled, email}` instead of tokens. That is passed to the browser as-is and
 * NO cookie is set; the session starts at /api/auth/mfa/verify or
 * /api/auth/mfa/enroll-confirm.
 */
export async function POST(request: Request) {
  let body: { email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  if (!body.email || !body.password) {
    return NextResponse.json(
      { error: "Email and password are required." },
      { status: 400 },
    );
  }

  try {
    const answer = await apiFetch<BackendTokenPair | MfaChallenge>("/api/auth/login/", {
      method: "POST",
      body: { email: body.email, password: body.password },
      headers: clientHeaders(request),
    });

    const outcome = await toSignInOutcome(answer);
    if (outcome.kind === "mfa") return NextResponse.json(outcome.challenge);

    // Signing in to an account closed in the last 30 days restores it.
    return NextResponse.json({ user: outcome.user, accountRestored: outcome.accountRestored });
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json(
        {
          error: error.message,
          // Lets the UI surface a "resend verification email" action. A
          // suspended or archived account is also refused with 403, but
          // verifying won't help.
          needsVerification:
            error.status === 403 &&
            ![ACCOUNT_SUSPENDED, ACCOUNT_ARCHIVED].includes(apiErrorCode(error.payload) ?? ""),
        },
        { status: error.status || 500 },
      );
    }
    return NextResponse.json({ error: "Sign in failed." }, { status: 500 });
  }
}
