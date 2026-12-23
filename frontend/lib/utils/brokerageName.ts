/**
 * Board feeds send most office names in capitals ("RE/MAX ROUGE RIVER REALTY
 * LTD."). Shouting names read badly on a card, so all-caps names become
 * title case while brand marks such as RE/MAX, KW or eXp keep their form.
 * Names that already use lowercase are left as the board sent them.
 */
const KEEP_UPPER = new Set(["RE/MAX", "KW", "GTA", "ON", "HQ", "LLP", "PREC", "IPRO", "REMAX", "TREB", "TRREB", "CIR"]);
const BRANDS: Record<string, string> = { EXP: "eXp", IPRO: "iPro", HOMELIFE: "HomeLife" };
const SMALL = new Set(["AND", "OF", "AT", "THE", "IN", "BY", "FOR", "TO", "DE", "DU"]);

function word(raw: string, index: number): string {
  const core = raw.replace(/[^A-Z0-9/&'-]/g, "");
  if (BRANDS[core]) return raw.replace(core, BRANDS[core]);
  if (KEEP_UPPER.has(core) || /\d/.test(core) || core.includes("/") || core === "&") return raw;
  if (index > 0 && SMALL.has(core)) return raw.toLowerCase();
  // Capitalise each part of hyphenated and apostrophe names: "O'NEIL-SMITH".
  return raw.toLowerCase().replace(/(^|[-'(])([a-z])/g, (_, sep: string, ch: string) => sep + ch.toUpperCase());
}

export function brokerageName(name: string | null | undefined): string {
  const trimmed = (name ?? "").replace(/\s+/g, " ").trim();
  if (!trimmed || /[a-z]/.test(trimmed)) return trimmed;
  return trimmed.split(" ").map(word).join(" ");
}
