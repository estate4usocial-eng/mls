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

/** Countries a verification code can be texted to. */
export const OTP_COUNTRIES = ["CA", "US"];

/**
 * +1 area codes that belong to other countries (Jamaica, the Bahamas, the
 * Dominican Republic…). Mirrors mls-backend accounts/phone.py, which enforces it.
 */
const NON_CANADA_US_AREA_CODES = new Set([
  "242", "246", "264", "268", "284", "345", "441", "473", "649", "658", "664",
  "721", "758", "767", "784", "809", "829", "849", "868", "869", "876",
]);
/** Toll-free and premium-rate: they can't receive texts. */
const NON_MOBILE_AREA_CODES = new Set(["800", "833", "844", "855", "866", "877", "888", "900"]);

/**
 * Why an E.164 number can't get a verification code, or null when it can.
 * Codes go to Canadian and US numbers only (US territories count as US).
 */
export function otpPhoneError(e164: string): string | null {
  const onlyCanadaUs = "Verification codes can only be sent to Canadian or US mobile numbers.";
  const invalid = "Enter a valid mobile number including the area code.";
  if (!e164.startsWith("+1")) return onlyCanadaUs;
  const match = /^\+1([2-9]\d{2})([2-9]\d{2})\d{4}$/.exec(e164);
  if (!match) return invalid;
  const [, area, exchange] = match;
  if (area.endsWith("11") || exchange.endsWith("11")) return invalid;
  if (NON_CANADA_US_AREA_CODES.has(area)) return onlyCanadaUs;
  if (NON_MOBILE_AREA_CODES.has(area)) return invalid;
  return null;
}

/** Every phone field on the site takes Canadian and US numbers only. */
export const PHONE_COUNTRIES = OTP_COUNTRIES;
/** The note shown under every phone field. */
export const PHONE_COUNTRIES_NOTE = "Canadian and US numbers only.";
export const ONLY_CANADA_US_PHONE = "Only Canadian and US phone numbers are accepted.";

/** True for a +1 area code that belongs to another country (e.g. 876 Jamaica). */
export function isNonCanadaUsAreaCode(areaCode: string): boolean {
  return NON_CANADA_US_AREA_CODES.has(areaCode);
}

/**
 * ONLY_CANADA_US_PHONE when a phone value is clearly from another country (a
 * non-+1 code, or a +1 Caribbean area code), otherwise null. Incomplete or
 * malformed numbers are left to validatePhone.
 */
export function phoneCountryError(value: string): string | null {
  const phone = (value || "").trim();
  if (!phone) return null;
  if (phone.startsWith("+") && !phone.startsWith("+1")) return ONLY_CANADA_US_PHONE;
  const digits = phone.replace(/\D/g, "");
  const national = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  if (national.length === 10 && isNonCanadaUsAreaCode(national.slice(0, 3))) return ONLY_CANADA_US_PHONE;
  return null;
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
