/**
 * The client's per-home-type pre-construction form, as stored in meta.
 *
 * `home_collections_json` holds one record per home type and
 * `deposit_plans_json` any number of deposit schedules. The backend validates
 * both (`mls/services/precon_form.py`); these helpers read them leniently and
 * write them back without empty values.
 */

export const HOME_TYPES_META_KEY = "home_collections_json";
export const DEPOSIT_PLANS_META_KEY = "deposit_plans_json";

export const MAX_HOME_TYPES = 10;
export const MAX_DEPOSIT_PLANS = 10;
export const MAX_INSTALLMENTS = 20;

/** The client's home type options, in their form's order. */
export const DEFAULT_HOME_TYPE_OPTIONS = [
  "Detached",
  "Semi-Detached",
  "Townhome",
  "Freehold Townhome",
  "Condo Townhome",
  "Condo Apartment",
  "Stacked Townhome",
] as const;

export const HOME_TYPE_TEXT_FIELDS = [
  "name",
  "home_type",
  "starting_price",
  "price_notes",
  "bedrooms_min",
  "bedrooms_max",
  "bathrooms_min",
  "bathrooms_max",
  "area_min",
  "area_max",
  "lot_size",
  "garage",
  "parking",
  "stories",
  "basement",
  "ownership",
  "locker",
  "maintenance_fee",
  "signing_amount",
  "closing",
  "notes",
  "floor_plan",
  // Older single values; kept so nothing imported is lost.
  "bedrooms",
  "bathrooms",
  "area",
] as const;

export type HomeTypeTextField = (typeof HOME_TYPE_TEXT_FIELDS)[number];

export type HomeTypeRecord = Record<HomeTypeTextField, string> & {
  incentives: string[];
  key_features: string[];
};

export interface DepositInstallment {
  milestone: string;
  timing: string;
  percentage: string;
  amount: string;
}

export interface DepositPlan {
  title: string;
  installments: DepositInstallment[];
}

const text = (value: unknown): string =>
  typeof value === "string" ? value : typeof value === "number" && Number.isFinite(value) ? String(value) : "";

const list = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(text).filter((item) => item.trim()) : [];

export function emptyHomeType(name = "", homeType = ""): HomeTypeRecord {
  const record = Object.fromEntries(HOME_TYPE_TEXT_FIELDS.map((field) => [field, ""])) as Record<
    HomeTypeTextField,
    string
  >;
  return { ...record, name, home_type: homeType, incentives: [], key_features: [] };
}

export const emptyInstallment = (): DepositInstallment => ({ milestone: "", timing: "", percentage: "", amount: "" });

function parseArray(raw: string | undefined): unknown[] {
  if (!raw?.trim()) return [];
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

export function parseHomeTypes(raw: string | undefined): HomeTypeRecord[] {
  return parseArray(raw)
    .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object" && !Array.isArray(row))
    .map((row) => {
      const record = emptyHomeType();
      for (const field of HOME_TYPE_TEXT_FIELDS) record[field] = text(row[field]);
      record.incentives = list(row.incentives);
      record.key_features = list(row.key_features);
      return record;
    });
}

export function parseDepositPlans(raw: string | undefined): DepositPlan[] {
  return parseArray(raw)
    .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object" && !Array.isArray(row))
    .map((plan) => ({
      title: text(plan.title),
      installments: (Array.isArray(plan.installments) ? plan.installments : [])
        .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object")
        .map((row) => ({
          milestone: text(row.milestone),
          timing: text(row.timing),
          percentage: text(row.percentage ?? row.percent),
          amount: text(row.amount),
        })),
    }));
}

/** JSON for meta, or "" when there is nothing to keep (which removes the key). */
export function serializeHomeTypes(records: HomeTypeRecord[]): string {
  const rows = records
    .map((record) => {
      const out: Record<string, string | string[]> = {};
      for (const field of HOME_TYPE_TEXT_FIELDS) {
        const value = record[field].trim();
        if (value) out[field] = value;
      }
      const incentives = record.incentives.map((item) => item.trim()).filter(Boolean);
      const features = record.key_features.map((item) => item.trim()).filter(Boolean);
      if (incentives.length) out.incentives = incentives;
      if (features.length) out.key_features = features;
      return out;
    })
    .filter((row) => Object.keys(row).length > 0);
  return rows.length ? JSON.stringify(rows) : "";
}

export function serializeDepositPlans(plans: DepositPlan[]): string {
  const rows = plans
    .map((plan, index) => {
      const installments = plan.installments
        .map((row) => {
          const out: Partial<DepositInstallment> = {};
          for (const key of ["milestone", "timing", "percentage", "amount"] as const) {
            const value = row[key].trim();
            if (value) out[key] = value;
          }
          return out;
        })
        .filter((row) => Object.keys(row).length > 0);
      const title = plan.title.trim();
      return title || installments.length ? { title: title || `Deposit structure ${index + 1}`, installments } : null;
    })
    .filter(Boolean);
  return rows.length ? JSON.stringify(rows) : "";
}

/** Sum of the percentage column (for the "total deposit" line). */
export function depositTotalPercent(plan: DepositPlan): number {
  return plan.installments.reduce((sum, row) => {
    const value = Number(row.percentage.replace(/[^\d.]/g, ""));
    return Number.isFinite(value) ? sum + value : sum;
  }, 0);
}

/** "36' Detached Homes" → "36' Detached Homes Floor Plans": "floor" keeps the file gated. */
export const floorPlanTitle = (name: string) => `${name.trim() || "Home type"} Floor Plans`.slice(0, 255);
