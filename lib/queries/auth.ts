"use client";

import { queryOptions } from "@tanstack/react-query";
import type { MfaChallenge, MfaEnrollment } from "@/lib/auth/mfa";
import type { AuthUser } from "@/lib/types/domain";
import { fetchJson } from "@/lib/queries/fetcher";
import { qk } from "@/lib/queries/keys";

/**
 * Auth reads and writes. AuthProvider is the only consumer of these; the rest
 * of the app reads the user through `useAuth()`.
 */

/**
 * The signed-in user. `staleTime: Infinity` because it only changes on events
 * this app causes (sign-in, sign-out, phone verify, social redirect), each of
 * which writes the cache directly — polling it would add nothing.
 */
export const authMeQuery = queryOptions({
  queryKey: qk.auth.me,
  queryFn: async ({ signal }) => {
    const data = await fetchJson<{ user?: AuthUser | null }>("/api/auth/me", {
      signal,
      cache: "no-store",
    });
    return data?.user ?? null;
  },
  staleTime: Infinity,
  gcTime: Infinity,
});

/** A session, or (staff accounts) the two-step verification challenge. */
export type SignInResponse = { user?: AuthUser | null; accountRestored?: boolean } | MfaChallenge;

export function loginRequest(input: { email: string; password: string }) {
  return fetchJson<SignInResponse>("/api/auth/login", {
    method: "POST",
    body: input,
    fallback: "Sign in failed.",
  });
}

export type RegisterInput = {
  name: string;
  email: string;
  password: string;
  phone: string;
  agreeTerms: boolean;
  emailRecommend?: boolean;
  emailWatchedProperty?: boolean;
  emailWatchedCommunity?: boolean;
  emailWatchedArea?: boolean;
  pushWatchedProperty?: boolean;
};

export function registerRequest(input: RegisterInput) {
  return fetchJson<{ detail?: string }>("/api/auth/register", {
    method: "POST",
    body: input,
    fallback: "Registration failed.",
  });
}

export function updateProfileRequest(input: {
  name?: string;
  email?: string;
  phone?: string;
}) {
  return fetchJson<{
    user?: AuthUser | null;
    emailVerificationSent?: boolean;
    pendingEmail?: string | null;
    detail?: string;
  }>("/api/auth/profile", {
    method: "PATCH",
    body: input,
    fallback: "Could not update profile.",
  });
}

export function changePasswordRequest(input: { currentPassword?: string; newPassword: string }) {
  return fetchJson<{ detail?: string }>("/api/auth/password", {
    method: "POST",
    body: input,
    fallback: "Could not change your password.",
  });
}

/** Close the account; it is erased after 30 days unless the user signs in again. */
export function deleteAccountRequest(confirm: string) {
  return fetchJson<{ detail?: string; purgeAfter?: string | null }>("/api/auth/account/delete", {
    method: "POST",
    body: { confirm },
    fallback: "Could not delete your account.",
  });
}

/** Agree to the Terms of Use, or confirm again after 90 days. Both boxes must be ticked first. */
export function acceptTermsRequest() {
  return fetchJson<{ user?: AuthUser | null }>("/api/auth/terms", {
    method: "POST",
    body: { agree: true, bonaFide: true },
    fallback: "We couldn't save your agreement. Please try again.",
  });
}

export function logoutRequest() {
  return fetchJson<unknown>("/api/auth/logout", { method: "POST" });
}

export function resendVerificationRequest(email: string) {
  return fetchJson<{ detail?: string }>("/api/auth/resend-verification", {
    method: "POST",
    body: { email },
    fallback: "Could not resend the verification email.",
  });
}

export function sendOtpRequest(phone: string) {
  return fetchJson<unknown>("/api/auth/otp", {
    method: "POST",
    body: { action: "send", phone },
  });
}

export function verifyOtpRequest(input: { phone: string; code: string }) {
  return fetchJson<unknown>("/api/auth/otp", {
    method: "POST",
    body: { action: "verify", ...input },
    fallback: "Invalid or expired code.",
  });
}

export function socialSignInRequest(body: {
  provider: "google" | "facebook";
  code?: string;
  id_token?: string;
  redirect_uri?: string;
}) {
  return fetchJson<SignInResponse>("/api/auth/social", {
    method: "POST",
    body,
    fallback: "Sign-in failed. Please try again.",
  });
}

/** "Forgot password?" — the reply is the same whether or not the email has an account. */
export function forgotPasswordRequest(email: string) {
  return fetchJson<{ detail?: string }>("/api/auth/password-reset", {
    method: "POST",
    body: { email },
    fallback: "We couldn't send the email right now. Please try again shortly.",
  });
}

/** Sets the new password from the emailed reset link. */
export function resetPasswordRequest(input: { token: string; password: string }) {
  return fetchJson<{ detail?: string }>("/api/auth/password-reset/confirm", {
    method: "POST",
    body: input,
    fallback: "We couldn't reset your password right now. Please try again shortly.",
  });
}

/* ------------------------------------------------ Two-step verification (staff) */

/**
 * The challenge token, when the browser holds it. After a Facebook redirect it
 * waits in an httpOnly cookie instead, and `null` lets the route use that.
 */
type MfaTokenInput = { mfaToken: string | null };

const withToken = (mfaToken: string | null) => (mfaToken ? { mfa_token: mfaToken } : {});

/** Starts setting up an authenticator: the QR code and the key to type in. */
export function mfaEnrollStartRequest({ mfaToken }: MfaTokenInput) {
  return fetchJson<MfaEnrollment>("/api/auth/mfa/enroll-start", {
    method: "POST",
    body: withToken(mfaToken),
    fallback: "Couldn't start setting up two-step verification.",
  });
}

/** Confirms the new authenticator with its first code. Starts the session. */
export function mfaEnrollConfirmRequest({ mfaToken, code }: MfaTokenInput & { code: string }) {
  return fetchJson<{ user?: AuthUser | null; accountRestored?: boolean; backup_codes?: string[] }>(
    "/api/auth/mfa/enroll-confirm",
    { method: "POST", body: { ...withToken(mfaToken), code }, fallback: "That code didn't work. Please try again." },
  );
}

/** The second sign-in step: a 6-digit code or a backup code. Starts the session. */
export function mfaVerifyRequest({ mfaToken, code, backupCode }: MfaTokenInput & { code?: string; backupCode?: string }) {
  return fetchJson<{ user?: AuthUser | null; accountRestored?: boolean; backupCodesRemaining?: number }>(
    "/api/auth/mfa/verify",
    {
      method: "POST",
      body: { ...withToken(mfaToken), ...(backupCode ? { backup_code: backupCode } : { code }) },
      fallback: "That code didn't work. Please try again.",
    },
  );
}
