import { NextResponse } from "next/server";
import { apiFetch } from "@/lib/api/client";
import { formatBackupCodeInput, isCompleteTotp, isValidBackupCode, sanitizeTotpInput } from "@/lib/auth/mfa";
import { clearMfaCookie, missingChallenge, mfaErrorResponse, readJsonBody, resolveMfaToken } from "@/lib/auth/mfaSession";
import { clientHeaders, startSession } from "@/lib/auth/signIn";
import type { BackendTokenPair } from "@/lib/types/backend";

/**
 * POST /api/auth/mfa/verify — `{mfa_token?, code}` or `{mfa_token?, backup_code}`.
 *
 * Proxies `POST /api/access/mfa/verify/`: the second sign-in step for an
 * enrolled staff account. A correct code (or an unused backup code, which the
 * backend then marks used) returns the normal token payload, and the session
 * cookies are set exactly as the password sign-in sets them. Wrong codes and
 * lockouts come back with the backend's own `detail` as `error`.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = await readJsonBody(request);
  if (!body) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  let proof: { code: string } | { backup_code: string };
  if (typeof body.backup_code === "string" && body.backup_code.trim()) {
    const backupCode = formatBackupCodeInput(body.backup_code);
    if (!isValidBackupCode(backupCode)) {
      return NextResponse.json({ error: "Backup codes look like abcd-1234." }, { status: 400 });
    }
    proof = { backup_code: backupCode };
  } else {
    const code = sanitizeTotpInput(typeof body.code === "string" ? body.code : "");
    if (!isCompleteTotp(code)) {
      return NextResponse.json({ error: "Enter the 6-digit code from your authenticator app." }, { status: 400 });
    }
    proof = { code };
  }

  const mfaToken = await resolveMfaToken(body.mfa_token);
  if (!mfaToken) return missingChallenge();

  try {
    const answer = await apiFetch<BackendTokenPair & { backup_codes_remaining?: unknown }>("/api/access/mfa/verify/", {
      method: "POST",
      body: { mfa_token: mfaToken, ...proof },
      headers: clientHeaders(request),
    });
    if (!answer?.access) {
      return NextResponse.json({ error: "Sign in failed. Please try again." }, { status: 502 });
    }
    const session = await startSession(answer);
    await clearMfaCookie();
    return NextResponse.json(
      {
        user: session.user,
        accountRestored: session.accountRestored,
        ...(typeof answer.backup_codes_remaining === "number" ? { backupCodesRemaining: answer.backup_codes_remaining } : {}),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return mfaErrorResponse(error, "That code didn't work. Please try again.");
  }
}
