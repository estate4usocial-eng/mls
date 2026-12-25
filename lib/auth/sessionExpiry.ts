/**
 * Staff sessions have an absolute lifetime (RBAC Phase 2): once it passes, the
 * backend refuses the refresh with `session_expired` and the person must sign
 * in again, with two-step verification.
 *
 * The refusal is noticed on the server (proxy.ts, or a route handler's lazy
 * refresh), which clears the auth cookies. The browser still has to be told,
 * so the server also drops a short-lived, readable notice cookie; the client
 * reads it, deletes it, and opens the sign-in dialog with the message. A
 * cookie (not a redirect or a header) because the refusal can happen on any
 * request: a page navigation or a background `/api/*` call.
 *
 * Client-safe: no server imports.
 */

import { SESSION_EXPIRED, SESSION_EXPIRED_MESSAGE, isSessionExpired } from "@/lib/auth/errorCodes";

export const SESSION_NOTICE_COOKIE = "ha_session_notice";
/** Long enough to survive a redirect and a slow page; short enough not to linger. */
export const SESSION_NOTICE_MAX_AGE = 60 * 10;

export type SessionNotice = typeof SESSION_EXPIRED;

/** Options for the notice cookie: readable by page scripts, sent to every path. */
export function sessionNoticeCookieOptions() {
  return {
    httpOnly: false,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_NOTICE_MAX_AGE,
  };
}

/** True when a refresh answer means "the staff session is over", not a transient failure. */
export function refreshRefusedAsExpired(status: number, body: unknown): boolean {
  return isSessionExpired(status, body);
}

/** The notice carried by a `Cookie` header / `document.cookie` string, if any. */
export function readSessionNotice(cookieString: string | null | undefined): SessionNotice | null {
  if (!cookieString) return null;
  for (const part of cookieString.split(";")) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() !== SESSION_NOTICE_COOKIE) continue;
    let value = part.slice(eq + 1).trim();
    try {
      value = decodeURIComponent(value);
    } catch {
      // Keep the raw value; only an exact match counts below.
    }
    return value === SESSION_EXPIRED ? SESSION_EXPIRED : null;
  }
  return null;
}

const NOTICE_MESSAGES: Record<SessionNotice, string> = {
  [SESSION_EXPIRED]: SESSION_EXPIRED_MESSAGE,
};

/** What the sign-in dialog says for a notice. */
export function sessionNoticeMessage(notice: SessionNotice): string {
  return NOTICE_MESSAGES[notice];
}

/** `document.cookie` assignment that deletes the notice. */
export const CLEAR_SESSION_NOTICE = `${SESSION_NOTICE_COOKIE}=; Max-Age=0; path=/; SameSite=Lax`;
