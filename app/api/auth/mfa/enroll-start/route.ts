import { NextResponse } from "next/server";
import { apiFetch } from "@/lib/api/client";
import type { MfaEnrollment } from "@/lib/auth/mfa";
import { missingChallenge, mfaErrorResponse, readJsonBody, resolveMfaToken } from "@/lib/auth/mfaSession";
import { getAccessToken } from "@/lib/auth/session";
import { clientHeaders } from "@/lib/auth/signIn";

/**
 * POST /api/auth/mfa/enroll-start — first step of setting up an authenticator.
 *
 * Proxies `POST /api/access/mfa/enroll/start/`, which creates (or replaces) an
 * unconfirmed device and answers `{secret, otpauth_uri, qr_svg}`. The caller
 * is identified by the sign-in challenge (`mfa_token` in the body, or the
 * parked cookie after a Facebook redirect); failing that, an already-verified
 * session re-enrolling is sent with its own access token. No cookie is set.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await readJsonBody(request)) ?? {};
  const mfaToken = await resolveMfaToken(body.mfa_token);
  const accessToken = mfaToken ? null : await getAccessToken();
  if (!mfaToken && !accessToken) return missingChallenge();

  try {
    const enrollment = await apiFetch<Partial<MfaEnrollment>>("/api/access/mfa/enroll/start/", {
      method: "POST",
      body: mfaToken ? { mfa_token: mfaToken } : {},
      token: accessToken,
      headers: clientHeaders(request),
    });
    if (typeof enrollment?.secret !== "string" || typeof enrollment.qr_svg !== "string") {
      return NextResponse.json({ error: "Couldn't start setting up two-step verification." }, { status: 502 });
    }
    return NextResponse.json(
      {
        secret: enrollment.secret,
        otpauth_uri: typeof enrollment.otpauth_uri === "string" ? enrollment.otpauth_uri : "",
        qr_svg: enrollment.qr_svg,
      } satisfies MfaEnrollment,
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return mfaErrorResponse(error, "Couldn't start setting up two-step verification.");
  }
}
