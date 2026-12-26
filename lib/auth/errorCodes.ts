/**
 * Machine-readable codes the backend adds to sign-in and Studio failures
 * (RBAC Phase 2), and the words the UI shows for them. Client-safe: no server
 * imports, so route handlers, proxy.ts and browser code all share it.
 *
 *  - 403 `mfa_required`: a Studio call made with a token that never passed
 *    two-step verification (any session from before Phase 2).
 *  - 403 `reauth_required`: a sensitive action without a fresh re-auth token.
 *  - 401 `session_expired`: a staff refresh past the absolute session lifetime.
 */

export const MFA_REQUIRED = "mfa_required";
export const REAUTH_REQUIRED = "reauth_required";
export const SESSION_EXPIRED = "session_expired";
/** 403 on sign-in: the account is suspended (Studio Security). */
export const ACCOUNT_SUSPENDED = "account_suspended";
/** 403 on sign-in (401 on a request): the account was archived from Studio -> Users. */
export const ACCOUNT_ARCHIVED = "account_archived";

export const MFA_REQUIRED_MESSAGE = "Sign in again with two-step verification to use the Studio.";
export const SESSION_EXPIRED_MESSAGE = "Your Studio session expired. Please sign in again.";

/** A code as DRF may render it: a string, or a one-item list from a validation error. */
function codeValue(value: unknown): string | null {
  const first = Array.isArray(value) ? value[0] : value;
  if (typeof first !== "string") return null;
  const text = first.trim();
  return text || null;
}

/**
 * The `code` of an error body. It is read from the top level (the backend's
 * `{"detail": "...", "code": "..."}`), from a nested `detail` object, or from
 * the `fields` / `error` wrapper some Studio route handlers put the backend's
 * payload in. Anything else gives null.
 */
export function apiErrorCode(payload: unknown, depth = 0): string | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload) || depth > 2) return null;
  const record = payload as Record<string, unknown>;
  const direct = codeValue(record.code);
  if (direct) return direct;
  for (const key of ["detail", "fields", "error"]) {
    const nested = record[key];
    if (nested && typeof nested === "object") {
      const found = apiErrorCode(nested, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

export function isMfaRequired(status: number, payload: unknown): boolean {
  return status === 403 && apiErrorCode(payload) === MFA_REQUIRED;
}

export function isReauthRequired(status: number, payload: unknown): boolean {
  return status === 403 && apiErrorCode(payload) === REAUTH_REQUIRED;
}

/**
 * The spec answers 401; 400 and 403 are accepted too, so a backend that picks
 * another 4xx for the same refusal still signs the person out cleanly.
 */
export function isSessionExpired(status: number, payload: unknown): boolean {
  return (status === 400 || status === 401 || status === 403) && apiErrorCode(payload) === SESSION_EXPIRED;
}

/** `{status, payload}` from an HttpError / ApiError (or anything shaped like one). */
function statusAndPayload(error: unknown): { status: number; payload: unknown } | null {
  if (!error || typeof error !== "object") return null;
  const { status, payload } = error as { status?: unknown; payload?: unknown };
  return typeof status === "number" ? { status, payload } : null;
}

export function isMfaRequiredError(error: unknown): boolean {
  const failure = statusAndPayload(error);
  return failure ? isMfaRequired(failure.status, failure.payload) : false;
}

export function isReauthRequiredError(error: unknown): boolean {
  const failure = statusAndPayload(error);
  return failure ? isReauthRequired(failure.status, failure.payload) : false;
}

export function isSessionExpiredError(error: unknown): boolean {
  const failure = statusAndPayload(error);
  return failure ? isSessionExpired(failure.status, failure.payload) : false;
}
