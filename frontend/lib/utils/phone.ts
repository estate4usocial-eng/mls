/**
 * Phone helpers for the OTP flow.
 *
 * Twilio Verify needs E.164 (`+14165550123`) and mls-v2 passes the number
 * through untouched, so normalisation has to happen here. The backend also
 * compares the verified number to later document-intent phones by exact string,
 * which is another reason to produce one canonical form.
 */

export interface DialCountry {
  code: string;
  label: string;
  dial: string;
}

/** Canada first (a GTA brokerage), then the GTA's most common origins. */
export const DIAL_COUNTRIES: DialCountry[] = [
  { code: "CA", label: "Canada", dial: "+1" },
  { code: "US", label: "United States", dial: "+1" },
  { code: "IN", label: "India", dial: "+91" },
  { code: "CN", label: "China", dial: "+86" },
  { code: "PK", label: "Pakistan", dial: "+92" },
  { code: "PH", label: "Philippines", dial: "+63" },
  { code: "GB", label: "United Kingdom", dial: "+44" },
  { code: "AE", label: "United Arab Emirates", dial: "+971" },
  { code: "HK", label: "Hong Kong", dial: "+852" },
  { code: "IR", label: "Iran", dial: "+98" },
  { code: "LK", label: "Sri Lanka", dial: "+94" },
  { code: "BD", label: "Bangladesh", dial: "+880" },
  { code: "KR", label: "South Korea", dial: "+82" },
  { code: "VN", label: "Vietnam", dial: "+84" },
  { code: "NG", label: "Nigeria", dial: "+234" },
  { code: "SA", label: "Saudi Arabia", dial: "+966" },
  { code: "AU", label: "Australia", dial: "+61" },
  { code: "DE", label: "Germany", dial: "+49" },
  { code: "FR", label: "France", dial: "+33" },
  { code: "IT", label: "Italy", dial: "+39" },
  { code: "PT", label: "Portugal", dial: "+351" },
  { code: "BR", label: "Brazil", dial: "+55" },
  { code: "MX", label: "Mexico", dial: "+52" },
];

/**
 * Normalises user input to E.164, or returns null when it can't be one.
 *
 * - Input that already starts with `+` is trusted for its country code.
 * - A NANP number typed as 10 digits, or 11 starting with 1, gets `+1`.
 * - Anything else gets `dial` prepended.
 */
export function toE164(input: string, dial = "+1"): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("+")) {
    const digits = trimmed.slice(1).replace(/\D/g, "");
    return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  }

  let digits = trimmed.replace(/\D/g, "");
  // A leading international prefix typed out ("00 44 …").
  if (digits.startsWith("00")) digits = digits.slice(2);

  const dialDigits = dial.replace(/\D/g, "");
  if (dialDigits === "1") {
    if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
    if (digits.length === 10) return `+1${digits}`;
    return null;
  }

  if (digits.startsWith(dialDigits) && digits.length > dialDigits.length + 6) {
    return `+${digits}`;
  }
  // Drop a national trunk 0 ("07911 …" → "+44 7911 …").
  const national = digits.replace(/^0+/, "");
  const full = `${dialDigits}${national}`;
  return full.length >= 8 && full.length <= 15 ? `+${full}` : null;
}

/** "+14165550123" → "+1 (416) 555-0123"; other countries are grouped loosely. */
export function formatPhone(e164: string): string {
  const match = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164);
  if (match) return `+1 (${match[1]}) ${match[2]}-${match[3]}`;
  return e164;
}

/** Masks all but the last four digits, for "we sent a code to …" copy. */
export function maskPhone(e164: string): string {
  const digits = e164.replace(/\D/g, "");
  if (digits.length <= 4) return e164;
  return `•••• ${digits.slice(-4)}`;
}

/**
 * Stored phone → the picker's country and the national part.
 *
 * `+<code>…` picks the country with the longest matching dial code (Canada
 * wins ties with the US, as both are +1); anything else is a Canadian number
 * as typed. Spaces in the national part are kept so a half-typed number reads
 * the way it was entered.
 */
export function splitPhone(value: string): { country: string; national: string } {
  const trimmed = (value || "").trim();
  if (!trimmed.startsWith("+")) return { country: "CA", national: trimmed };
  const digits = trimmed.slice(1).replace(/\D/g, "");
  const byLength = [...DIAL_COUNTRIES].sort((a, b) => b.dial.length - a.dial.length);
  const match = byLength.find((c) => digits.startsWith(c.dial.slice(1)));
  if (!match) return { country: "CA", national: trimmed };
  const code = match.dial.slice(1);
  // Drop "+<code>" and any separator after it, keep the rest as typed.
  const rest = trimmed.replace(new RegExp(`^\\+\\s*${code}[\\s.-]*`), "");
  const country = match.dial === "+1" ? "CA" : match.code;
  return { country, national: rest };
}

/**
 * Picker country + typed number → the value forms store: E.164 when it is a
 * valid number, otherwise "<dial> <as typed>" so validation can explain what's
 * missing; "" when nothing was typed.
 */
export function joinPhone(dial: string, national: string): string {
  const typed = (national || "").trim();
  if (!typed) return "";
  return toE164(typed, dial) ?? `${dial} ${typed}`;
}
