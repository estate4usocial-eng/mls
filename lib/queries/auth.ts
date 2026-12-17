"use client";

import { queryOptions } from "@tanstack/react-query";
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

export function loginRequest(input: { email: string; password: string }) {
  return fetchJson<{ user?: AuthUser | null; accountRestored?: boolean }>("/api/auth/login", {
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
  return fetchJson<{ user?: AuthUser | null; accountRestored?: boolean }>("/api/auth/social", {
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
