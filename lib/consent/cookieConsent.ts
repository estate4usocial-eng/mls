/** Optional cookies a visitor allowed. Essential cookies are always on. */
export interface CookieChoices {
  analytics: boolean;
  marketing: boolean;
}

export const REJECT_ALL: CookieChoices = { analytics: false, marketing: false };
export const ACCEPT_ALL: CookieChoices = { analytics: true, marketing: true };

/** Window event that reopens the cookie dialog (footer "Cookie settings"). */
export const COOKIE_SETTINGS_EVENT = "homeatlas:cookie-settings";

/** The saved choice; null when there is none and the visitor must be asked. */
export function parseConsent(stored: string | null): CookieChoices | null {
  // Saved by the old bottom bar.
  if (stored === "accepted") return ACCEPT_ALL;
  if (stored === "essential") return REJECT_ALL;
  if (!stored) return null;
  try {
    const value = JSON.parse(stored) as Partial<CookieChoices> | null;
    if (!value || typeof value !== "object") return null;
    return { analytics: value.analytics === true, marketing: value.marketing === true };
  } catch {
    return null;
  }
}
