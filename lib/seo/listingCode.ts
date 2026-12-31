/**
 * The short code that ends an MLS listing URL:
 * `/property/84-dorset-drive-brampton-{code}`.
 *
 * An address alone does not name one listing (the same home can be for sale
 * and for lease, or listed again later; a tower shares one street address), so
 * the URL carries the listing key too, packed so the MLS® number is not what
 * people see. The code turns back into the key without a lookup.
 */

/** Optional one- or two-letter board prefix, then the number: W12345678, 28712345. */
const KEY = /^([A-Z]{0,2})([1-9]\d{4,10})$/;
/** Prefixes: none, A–Z, AA–ZZ. */
const PREFIXES = 1 + 26 + 26 * 26;
const A = 65;

const checkDigit = (value: number) => (value % 35).toString(36);

function prefixNumber(prefix: string): number {
  if (!prefix) return 0;
  const first = prefix.charCodeAt(0) - A;
  if (prefix.length === 1) return 1 + first;
  return 27 + first * 26 + (prefix.charCodeAt(1) - A);
}

function prefixText(value: number): string {
  if (value === 0) return "";
  if (value < 27) return String.fromCharCode(A + value - 1);
  const pair = value - 27;
  return String.fromCharCode(A + Math.floor(pair / 26), A + (pair % 26));
}

/** "W12345678" → its code, or null for a key in another shape. */
export function encodeListingKey(listingKey: string): string | null {
  const match = KEY.exec(listingKey);
  if (!match) return null;
  const value = Number(match[2]) * PREFIXES + prefixNumber(match[1]);
  return value.toString(36) + checkDigit(value);
}

/** The listing key a code stands for, or null when it is not one of ours. */
export function decodeListingCode(code: string): string | null {
  if (!/^[0-9a-z]{6,10}$/.test(code)) return null;
  const value = parseInt(code.slice(0, -1), 36);
  if (!Number.isSafeInteger(value) || checkDigit(value) !== code.slice(-1)) return null;
  const key = prefixText(value % PREFIXES) + Math.floor(value / PREFIXES);
  // Round trip: rejects words and leading zeros that merely look like a code.
  return encodeListingKey(key) === code ? key : null;
}
