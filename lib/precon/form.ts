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

/** The client's last checkbox; a type named "Other" gets its own card. */
export const OTHER_HOME_TYPE = "Other";

/** Suggestions only: the client's form lets authors type their own. */
export const BASEMENT_SUGGESTIONS = ["Included", "Optional", "Finished", "Unfinished", "No basement", "Varies by model"] as const;
export const LOCKER_SUGGESTIONS = ["Included", "Available", "Not applicable", "Varies by unit"] as const;
export const PHOTO_LABELS = [
  "Main cover image",
  "Exterior render",
  "Interior render",
  "Community rendering",
  "Project lifestyle",
  "Site plan / amenities",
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

/* -------------------------------------------------------------------------- */
/* Documents & files (section 09 of the client's form)                         */
/* -------------------------------------------------------------------------- */

export const DOCUMENTS_META_KEY = "documents_json";
export const MAX_DOCUMENTS = 60;

/** "Price list & floor plans" and "Features, finishes & site plan". */
export type DocumentGroup = "plans" | "finishes";

export interface ProjectDocument {
  group: DocumentGroup;
  label: string;
  /** A home type's name, or "" for the whole project. */
  homeType: string;
  url: string;
  mimeType: string;
}

/** Label suggestions, as the client's form offers them. */
export const DOCUMENT_LABELS: Record<DocumentGroup, readonly string[]> = {
  plans: ["Price list", "Floor plans", "Brochure", "Deposit structure"],
  finishes: ["Features & finishes guide", "Site plan", "Site map"],
};

export const emptyDocument = (group: DocumentGroup): ProjectDocument => ({
  group,
  label: "",
  homeType: "",
  url: "",
  mimeType: "",
});

export function parseDocuments(raw: string | undefined): ProjectDocument[] {
  return parseArray(raw)
    .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object" && !Array.isArray(row))
    .map((row) => ({
      group: row.group === "finishes" ? "finishes" : "plans",
      label: text(row.label),
      homeType: text(row.home_type),
      url: text(row.url),
      mimeType: text(row.mime_type),
    }));
}

/** JSON for meta (rows without a file are dropped), or "" to remove the key. */
export function serializeDocuments(documents: ProjectDocument[]): string {
  const rows = documents
    .filter((doc) => doc.url.trim())
    .map((doc) => {
      const out: Record<string, string> = { group: doc.group, label: doc.label.trim(), url: doc.url.trim() };
      if (doc.homeType.trim()) out.home_type = doc.homeType.trim();
      if (doc.mimeType.trim()) out.mime_type = doc.mimeType.trim();
      return out;
    });
  return rows.length ? JSON.stringify(rows) : "";
}

/** Gated document meta keys used before the documents list existed. */
export const LEGACY_DOCUMENT_META: ReadonlyArray<{ key: string; label: string }> = [
  { key: "price_list_url", label: "Price list" },
  { key: "floor_plan_url", label: "Floor plans" },
  { key: "brochure_url", label: "Brochure" },
];

/** Attachments the public page treats as gated documents (by title keyword). */
export const isGatedTitle = (title: string) => /floor|price|brochure/i.test(title);

const isImageFile = (url: string, mimeType: string) =>
  mimeType ? mimeType.startsWith("image/") : /\.(jpe?g|png|webp|gif|avif)(\?|$)/i.test(url);

/**
 * Older projects keep documents as gated attachments (per-type floor plans,
 * "… Price List.pdf") and three meta links. Move them into the documents list
 * so the form shows every file in one place; photos stay attachments.
 */
export function splitLegacyDocuments(
  attachments: Array<{ url: string; title: string; mimeType: string }>,
  meta: Record<string, string>,
  homeTypes: HomeTypeRecord[],
): { photos: typeof attachments; documents: ProjectDocument[] } {
  const documents: ProjectDocument[] = [];
  const photos: typeof attachments = [];
  for (const file of attachments) {
    const image = isImageFile(file.url, file.mimeType);
    if (image && !isGatedTitle(file.title)) {
      photos.push(file);
      continue;
    }
    const owner = homeTypes.find(
      (type) => type.floor_plan && type.floor_plan.trim().toLowerCase() === file.title.trim().toLowerCase(),
    );
    documents.push({
      group: isGatedTitle(file.title) ? "plans" : "finishes",
      label: file.title || fileLabel(file.url),
      homeType: owner?.name ?? "",
      url: file.url,
      mimeType: file.mimeType,
    });
  }
  for (const { key, label } of LEGACY_DOCUMENT_META) {
    const url = (meta[key] ?? "").trim();
    if (url && !documents.some((doc) => doc.url === url)) {
      documents.push({ group: "plans", label, homeType: "", url, mimeType: "" });
    }
  }
  return { photos, documents };
}

/** "…/Townhome%20Price%20List.pdf?x" → "Townhome Price List". */
export function fileLabel(url: string): string {
  try {
    const name = decodeURIComponent(url.split("?")[0].split("/").pop() || "");
    return name.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[-_]+/g, " ").trim();
  } catch {
    return "";
  }
}

/* -------------------------------------------------------------------------- */
/* Ranges typed as text ("3-4", "2,060 - 2,689 sq ft")                         */
/* -------------------------------------------------------------------------- */

const NUMBERS = /\d[\d,]*(?:\.\d+)?/g;

/** "2,060 - 2,689 sq ft" → ["2060", "2689"]; "3" → ["3", ""]. */
export function splitRange(value: string): [string, string] {
  const found = (value.match(NUMBERS) ?? []).map((n) => n.replace(/,/g, ""));
  const low = found[0] ?? "";
  const high = found[1] && found[1] !== low ? found[1] : "";
  return [low, high];
}

/** ["3", "4"] → "3-4"; ["3", ""] → "3". */
export const joinRange = (low: string, high: string) =>
  [low.trim(), high.trim()].filter(Boolean).filter((v, i, all) => all.indexOf(v) === i).join("-");

const YEARS = /(?:19|20)\d{2}/g;

/** Minimum / maximum closing years from the form fields, else from `occupancy_year` text. */
export function closingRange(meta: Record<string, string>): [string, string] {
  const min = (meta.closing_min ?? "").trim();
  const max = (meta.closing_max ?? "").trim();
  if (min || max) return [min, max];
  const years = (meta.occupancy_year ?? "").match(YEARS) ?? [];
  if (!years.length) return ["", ""];
  const sorted = [...years].sort();
  return [sorted[0], sorted.length > 1 && sorted.at(-1) !== sorted[0] ? sorted.at(-1)! : ""];
}

/** "2027" + "2028" → "2027–2028" (the text the public page shows as Closing). */
export function closingText(min: string, max: string): string {
  const a = min.trim();
  const b = max.trim();
  if (a && b && a !== b) return `${a}–${b}`;
  return a || b;
}

/** Location highlights: one per line in the form, "|"-separated in meta. */
export const highlightsToLines = (value: string) => value.split("|").join("\n");
export const linesToHighlights = (value: string) => value.split("\n").join("|");
