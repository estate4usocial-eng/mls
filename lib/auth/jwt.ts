/**
 * Reads a JWT's `exp` claim WITHOUT verifying the signature.
 *
 * This is only used to decide *when to refresh* — never to trust anything in
 * the token. The backend verifies every token on every call, so a forged or
 * tampered token gains nothing here: at worst it skips a refresh and the
 * backend rejects it.
 */
export function tokenExpiresAt(token: string | null | undefined): number | null {
  const part = token?.split(".")[1];
  if (!part) return null;
  try {
    const base64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const payload: unknown = JSON.parse(atob(padded));
    const exp = payload && typeof payload === "object" ? (payload as { exp?: unknown }).exp : undefined;
    return typeof exp === "number" ? exp * 1000 : null;
  } catch {
    return null;
  }
}

/** Expired, or close enough that a request made now could outlive it. */
export function isTokenExpiring(token: string | null | undefined, skewMs = 20_000): boolean {
  const exp = tokenExpiresAt(token);
  return exp !== null && exp - Date.now() < skewMs;
}
