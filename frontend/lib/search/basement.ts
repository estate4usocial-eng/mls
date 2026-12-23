/**
 * Basement filter. Buyers pick any number of kinds; a listing matches when it
 * has any of them (the backend ORs them). URL: `basement=finished,walkout`.
 * "Apartment" (a rental suite / separate entrance) and "walk-out" (a door
 * straight to the yard) are separate kinds.
 */
export const BASEMENT_KINDS = ["yes", "finished", "unfinished", "apartment", "walkout", "none"] as const;
export type BasementKind = (typeof BASEMENT_KINDS)[number];

const KIND_SET: ReadonlySet<string> = new Set(BASEMENT_KINDS);

/** Pill labels inside the Basement field. */
export const BASEMENT_PILL_LABELS: Record<BasementKind, string> = {
  yes: "Has basement",
  finished: "Finished",
  unfinished: "Unfinished",
  apartment: "Apartment",
  walkout: "Walk-out",
  none: "No basement",
};

/** Standalone chip text (search chips, saved searches). */
export const BASEMENT_CHIP_LABELS: Record<BasementKind, string> = {
  yes: "Has basement",
  finished: "Finished basement",
  unfinished: "Unfinished basement",
  apartment: "Basement apartment",
  walkout: "Walk-out basement",
  none: "No basement",
};

/** MLS pills, in display order. */
export const MLS_BASEMENT_OPTIONS: ReadonlyArray<{ value: BasementKind; label: string }> = (
  ["finished", "unfinished", "apartment", "walkout"] as const
).map((value) => ({ value, label: BASEMENT_PILL_LABELS[value] }));

/** Known kinds from CSV strings, arrays or repeated params; undefined when none. */
export function parseBasements(input: unknown): BasementKind[] | undefined {
  const raw = Array.isArray(input) ? input : [input];
  const out: BasementKind[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    for (const part of item.split(",")) {
      const kind = part.trim().toLowerCase();
      if (KIND_SET.has(kind) && !out.includes(kind as BasementKind)) out.push(kind as BasementKind);
    }
  }
  return out.length ? out : undefined;
}

/** "Finished, Walk-out" for summaries; null when nothing is picked. */
export function basementSummary(values?: readonly string[] | null): string | null {
  const kinds = parseBasements(values ? [...values] : undefined);
  return kinds ? kinds.map((kind) => BASEMENT_PILL_LABELS[kind]).join(", ") : null;
}

/** One chip per picked kind. */
export function basementChips(values?: readonly string[] | null): Array<{ kind: BasementKind; label: string }> {
  return (parseBasements(values ? [...values] : undefined) ?? []).map((kind) => ({
    kind,
    label: BASEMENT_CHIP_LABELS[kind],
  }));
}
