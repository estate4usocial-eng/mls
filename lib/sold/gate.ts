/**
 * HouseSigma-style sold / VOW data gate.
 *
 * Backend is the authority (`sold_locked`, `sold_login_required`,
 * `access: "login_required"`). Anonymous clients also lock on sold /
 * off-market status so a stale cache never leaks close prices.
 */

import type { AuthUser, ListingTransaction, PropertyStatus } from "@/lib/types/domain";

/** Off-market / historical statuses that require auth for full VOW fields. */
const RESTRICTED_STATUSES = new Set([
  "sold",
  "Sold",
  "closed",
  "Closed",
  "leased",
  "Leased",
  "rented",
  "Rented",
  "expired",
  "Expired",
  "withdrawn",
  "Withdrawn",
  "terminated",
  "Terminated",
  "cancelled",
  "Canceled",
  "cancelled",
  "suspended",
  "Suspended",
]);

export type SoldGateInput = {
  /** True when a signed-in user is present. */
  isAuthenticated: boolean;
  /** Per-row / detail flag from the API. */
  soldLocked?: boolean | null;
  /** Top-level filter / rail envelope flag. */
  responseSoldLocked?: boolean | null;
  /** Explicit `sold_login_required` from the API. */
  soldLoginRequired?: boolean | null;
  /** Envelope `access` (e.g. `"login_required"`). */
  access?: string | null;
  status?: PropertyStatus | string | null;
  transaction?: ListingTransaction | string | null;
};

/** Envelope / row shape the MLS API uses for locked sold stubs. */
export type SoldLockEnvelope = {
  sold_locked?: boolean | null;
  sold_login_required?: boolean | null;
  access?: string | null;
  soldLocked?: boolean | null;
};

/** True when a raw or mapped API envelope says sold data needs login. */
export function isSoldLocked(response: SoldLockEnvelope | null | undefined): boolean {
  if (!response) return false;
  if (response.sold_locked === true || response.soldLocked === true) return true;
  if (response.sold_login_required === true) return true;
  if (response.access === "login_required") return true;
  return false;
}

/** Whether sold prices / historical VOW details must stay hidden. */
export function isSoldDataLocked(input: SoldGateInput): boolean {
  if (input.isAuthenticated) return false;
  if (
    input.soldLocked === true ||
    input.responseSoldLocked === true ||
    input.soldLoginRequired === true ||
    input.access === "login_required"
  ) {
    return true;
  }
  if (input.transaction === "sold") return true;
  const status = (input.status ?? "").trim();
  if (RESTRICTED_STATUSES.has(status)) return true;
  const lower = status.toLowerCase();
  if (
    lower === "sold" ||
    lower === "closed" ||
    lower === "leased" ||
    lower === "rented" ||
    lower === "expired" ||
    lower === "withdrawn" ||
    lower === "terminated" ||
    lower === "cancelled" ||
    lower === "canceled" ||
    lower === "suspended"
  ) {
    return true;
  }
  return false;
}

/**
 * Sold search / map / trends surfaces that need auth before showing results.
 * Prefer calling before a fetch; also re-check after a locked stub response.
 */
export function requireAuthForSold(input: {
  isAuthenticated: boolean;
  transaction?: ListingTransaction | string | null;
  status?: string | null;
  response?: SoldLockEnvelope | null;
}): boolean {
  if (input.isAuthenticated) return false;
  if (input.transaction === "sold") return true;
  const status = (input.status ?? "").trim().toLowerCase();
  if (status === "sold" || status === "closed") return true;
  return isSoldLocked(input.response);
}

/** Never return a close price for anonymous (or API-locked) payloads. */
export function safeClosePrice(
  user: AuthUser | null | undefined,
  closePrice: number | null | undefined,
  soldLocked?: boolean | null,
): number | null {
  if (!canViewSold(user) || soldLocked) return null;
  return closePrice ?? null;
}

/** Signed in, and the Terms of Use are accepted and confirmed (VOW rules). */
export function canViewSold(user: AuthUser | null | undefined): boolean {
  return Boolean(user) && (user?.soldAccess ?? "ok") === "ok";
}

/** True when a status string is historically / off-market (VOW-sensitive). */
export function isRestrictedListingStatus(status: string | null | undefined): boolean {
  if (!status) return false;
  if (RESTRICTED_STATUSES.has(status)) return true;
  const lower = status.trim().toLowerCase();
  return (
    lower === "sold" ||
    lower === "closed" ||
    lower === "leased" ||
    lower === "rented" ||
    lower === "expired" ||
    lower === "withdrawn" ||
    lower === "terminated" ||
    lower === "cancelled" ||
    lower === "canceled" ||
    lower === "suspended"
  );
}
