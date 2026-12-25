import { NextResponse } from "next/server";
import { apiFetch } from "@/lib/api/client";
import { backupCodesFrom, isCompleteTotp, sanitizeTotpInput } from "@/lib/auth/mfa";
import { clearMfaCookie, missingChallenge, mfaErrorResponse, readJsonBody, resolveMfaToken } from "@/lib/auth/mfaSession";
import { clientHeaders, startSession } from "@/lib/auth/signIn";
import type { BackendTokenPair } from "@/lib/types/backend";

/**
 * POST /api/auth/mfa/enroll-confirm — `{mfa_token?, code}`.
 *
 * Proxies `POST /api/access/mfa/enroll/confirm/`. A correct code confirms the
 * new authenticator, and the backend answers with the normal token payload
 * plus ten one-time `backup_codes`. The session cookies are set exactly as the
 * password sign-in sets them (`startSession`), and the browser gets the user
 * and the backup codes, which it shows once.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = await readJsonBody(request);
  if (!body) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const code = sanitizeTotpInput(typeof body.code === "string" ? body.code : "");
  if (!isCompleteTotp(code)) {
    return NextResponse.json({ error: "Enter the 6-digit code from your authenticator app." }, { status: 400 });
  }
  const mfaToken = await resolveMfaToken(body.mfa_token);
  if (!mfaToken) return missingChallenge();

  try {
    const answer = await apiFetch<BackendTokenPair & { backup_codes?: unknown }>("/api/access/mfa/enroll/confirm/", {
      method: "POST",
      body: { mfa_token: mfaToken, code },
      headers: clientHeaders(request),
    });
    if (!answer?.access) {
      return NextResponse.json({ error: "Two-step verification couldn't be set up. Please try again." }, { status: 502 });
    }
    const session = await startSession(answer);
    await clearMfaCookie();
    return NextResponse.json(
      { user: session.user, accountRestored: session.accountRestored, backup_codes: backupCodesFrom(answer) },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return mfaErrorResponse(error, "That code didn't work. Please try again.");
  }
}
