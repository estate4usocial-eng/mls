/**
 * Two-step verification (authenticator app, RBAC Phase 2): the shapes the
 * sign-in routes pass to the browser, and the pure helpers the MFA screens use.
 * Client-safe: no server imports.
 *
 * Staff sign-in is two calls. The password / Google / Facebook step answers
 * with an `MfaChallenge` instead of a session; the browser then proves the
 * second factor (a 6-digit code, or a one-time backup code) and only that
 * second call sets the session cookies.
 */

/** What a sign-in route returns for a staff account in place of a session. */
export interface MfaChallenge {
  mfa_required: true;
  /** Signed, 10-minute token naming the account. Never a session. */
  mfa_token: string;
  /** False: the account has no authenticator yet and must enrol first. */
  enrolled: boolean;
  /** Masked address ("j•••@example.com"), for display only. */
  email: string;
}

/** `POST /api/auth/mfa/enroll-start`: a fresh, unconfirmed authenticator secret. */
export interface MfaEnrollment {
  secret: string;
  otpauth_uri: string;
  /** SVG markup of the QR code, drawn by our backend. */
  qr_svg: string;
}

/** True for a sign-in response that asks for the second step. */
export function isMfaChallenge(value: unknown): value is MfaChallenge {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return record.mfa_required === true && typeof record.mfa_token === "string" && record.mfa_token.length > 0;
}

/** The challenge as the browser gets it: only the four documented keys. */
export function toMfaChallenge(value: MfaChallenge): MfaChallenge {
  return {
    mfa_required: true,
    mfa_token: value.mfa_token,
    enrolled: value.enrolled === true,
    email: typeof value.email === "string" ? value.email : "",
  };
}

/* ------------------------------------------------------------ 6-digit codes */

export const TOTP_LENGTH = 6;

/**
 * Digits only, at most six. Pasted codes often carry spaces ("123 456"), a
 * dash, or the app's label, so everything but digits is dropped.
 */
export function sanitizeTotpInput(value: string): string {
  return value.replace(/\D+/g, "").slice(0, TOTP_LENGTH);
}

export function isCompleteTotp(value: string): boolean {
  return /^\d{6}$/.test(value);
}

/* ------------------------------------------------------------- Backup codes */

/** Backup codes are `xxxx-xxxx` from `[a-z0-9]`. */
export const BACKUP_CODE_PATTERN = /^[a-z0-9]{4}-[a-z0-9]{4}$/;

/**
 * Formats what the person types into `xxxx-xxxx` as they go: lower-cased,
 * anything outside `[a-z0-9]` dropped, the dash added after the fourth
 * character, eight characters at most.
 */
export function formatBackupCodeInput(value: string): string {
  const chars = value.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 8);
  return chars.length > 4 ? `${chars.slice(0, 4)}-${chars.slice(4)}` : chars;
}

export function isValidBackupCode(value: string): boolean {
  return BACKUP_CODE_PATTERN.test(value);
}

/**
 * The codes a backend answer carries: a bare list, or `{backup_codes}` /
 * `{codes}`. Non-strings and blanks are dropped.
 */
export function backupCodesFrom(payload: unknown): string[] {
  const list = Array.isArray(payload)
    ? payload
    : payload && typeof payload === "object"
      ? ((payload as Record<string, unknown>).backup_codes ?? (payload as Record<string, unknown>).codes)
      : null;
  if (!Array.isArray(list)) return [];
  return list.filter((code): code is string => typeof code === "string" && code.trim() !== "").map((code) => code.trim());
}

/** The .txt the "Download" button saves. */
export function backupCodesText(codes: readonly string[], options: { email?: string; createdAt?: Date } = {}): string {
  const created = options.createdAt ?? new Date();
  const lines = [
    "HomeAtlas Studio: two-step verification backup codes",
    options.email ? `Account: ${options.email}` : null,
    `Created: ${created.toISOString().slice(0, 10)}`,
    "",
    "Each code works once. Use one when you can't reach your authenticator app.",
    "Keep them somewhere safe, like a password manager.",
    "",
    ...codes.map((code, index) => `${String(index + 1).padStart(2, " ")}. ${code}`),
    "",
  ];
  return lines.filter((line): line is string => line !== null).join("\n");
}

export const BACKUP_CODES_FILENAME = "homeatlas-backup-codes.txt";

/* ---------------------------------------------------------------- QR + key */

/**
 * An `<img>`-ready data URI for the backend's QR SVG, or null when the markup
 * isn't an SVG document. The QR is drawn as an image, never injected into the
 * page: an SVG loaded through `<img>` can't run script or load anything, so
 * even unexpected markup is inert.
 */
export function qrSvgDataUri(svg: unknown): string | null {
  if (typeof svg !== "string") return null;
  const markup = svg.trim();
  // An XML prolog or comment may come first; the document must be an <svg>.
  if (!/^(?:<\?xml[^>]*\?>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(markup)) return null;
  if (!/<\/svg>\s*$/i.test(markup)) return null;
  if (markup.length > 200_000) return null;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
}

/** The base32 secret in groups of four, easier to type into an app by hand. */
export function formatSecret(secret: string): string {
  return secret.replace(/\s+/g, "").toUpperCase().replace(/(.{4})(?=.)/g, "$1 ");
}
