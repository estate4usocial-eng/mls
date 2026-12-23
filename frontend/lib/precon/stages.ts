/**
 * Pre-construction sales stages: the client's form vocabulary, in the order a
 * project moves through them. Keys match the backend `SALES_STAGE_CHOICES`;
 * older keys (`vip_release`, `now_selling`…) are unchanged so saved searches
 * and links keep working.
 */
export const PRECON_SALES_STAGES = [
  { value: "coming_soon", label: "Coming Soon" },
  { value: "registering_now", label: "Registering Now" },
  { value: "vip_release", label: "VIP Launch" },
  { value: "now_selling", label: "Now Selling" },
  { value: "under_construction", label: "Under Construction" },
  { value: "move_in_ready", label: "Move-in Ready" },
  { value: "sold_out", label: "Sold Out" },
] as const;

export type PreconSalesStage = (typeof PRECON_SALES_STAGES)[number]["value"];

const LABELS = Object.fromEntries(PRECON_SALES_STAGES.map((s) => [s.value, s.label])) as Record<
  PreconSalesStage,
  string
>;

export function isPreconSalesStage(value: unknown): value is PreconSalesStage {
  return typeof value === "string" && value in LABELS;
}

export function salesStageLabel(stage: PreconSalesStage | null): string | null {
  return stage ? (LABELS[stage] ?? null) : null;
}

/** Ownership for pre-construction, as the client's form names it. */
export const PRECON_OWNERSHIP_VALUES = ["Freehold", "Condominium", "Leasehold", "POTL"] as const;
