/** Shared editorial resource config for list edit + dedicated create pages. */

export const FIELD_LABELS: Record<string, string> = {
  title: "Title",
  label: "Short tag",
  icon: "Icon",
  amount_text: "Amount shown",
  description: "Description",
  source_url: "Website URL",
  reviewed_at: "Last checked",
  is_active: "Show on the site",
  display_order: "Order on the page",
  name: "Name",
  category: "Category",
  website_url: "Website",
  logo_url: "Logo image",
  city_key: "City key",
  city_label: "City name",
  image_url: "Photo",
  credit: "Photo credit",
  source: "Source",
  url: "Article link",
  is_hidden: "Hide from the homepage",
};

export const FIELD_HINTS: Record<string, string> = {
  city_key: "Lowercase city name, such as mississauga or richmond hill. The tile uses this to find the photo.",
  display_order:
    "Use Pin to homepage (Order 1–3) for partners and incentives. Or set Order manually — 1–3 show on the homepage.",
  reviewed_at: "Use a date like 2026-10-10, or leave it blank.",
  is_active: "Turn this off to keep the row here without showing it to visitors.",
  is_hidden: "Hidden headlines leave the homepage and /news until you show them again.",
  image_url: "Upload a photo or paste an image link. At least 800×450 pixels.",
  logo_url: "Upload a logo or paste an image link.",
  url: "Full https link to the original article. The card opens a HomeAtlas news page with this link.",
  source_url: "Full https link. Shown on the card as Visit website and opens in a new tab.",
  website_url: "Full https link. Shown on the card as Visit website.",
  icon: "Pick the glyph shown on the homepage card.",
};

export const IMAGE_FIELDS = new Set(["image_url", "logo_url"]);

export const INCENTIVE_ICONS = [
  { value: "home", label: "Home" },
  { value: "savings", label: "Savings" },
  { value: "green", label: "Green" },
  { value: "construction", label: "Construction" },
  { value: "equity", label: "Equity" },
  { value: "retirement", label: "Retirement" },
] as const;

export type EditorialResource = "incentives" | "partners" | "news";

export type EditorialResourceConfig = {
  resource: EditorialResource;
  title: string;
  createTitle: string;
  lede: string;
  createLede: string;
  listHref: string;
  idKey: string;
  fields: string[];
  createDefaults: Record<string, unknown>;
  headingKeys: string[];
};

export const EDITORIAL_RESOURCES: Record<EditorialResource, EditorialResourceConfig> = {
  incentives: {
    resource: "incentives",
    title: "Buyer incentives",
    createTitle: "New incentive",
    lede: "All programs appear on /incentives. Set Order to pin up to three on the homepage (lowest numbers first).",
    createLede: "Details for the card, including a website URL for Visit website. Use Pin to homepage for the home strip.",
    listHref: "/studio/incentives",
    idKey: "id",
    fields: ["title", "label", "icon", "amount_text", "description", "source_url", "reviewed_at", "is_active", "display_order"],
    createDefaults: {
      title: "",
      label: "",
      icon: "home",
      amount_text: "",
      description: "",
      source_url: "",
      reviewed_at: "",
      is_active: true,
      display_order: 10,
    },
    headingKeys: ["title"],
  },
  partners: {
    resource: "partners",
    title: "Partners",
    createTitle: "New partner",
    lede: "All partners appear on /partners. Set Order to pin up to three on the homepage (lowest numbers first).",
    createLede: "Name, logo, and link. Use a low Order (1–3) to pin it on the homepage.",
    listHref: "/studio/partners",
    idKey: "id",
    fields: ["name", "category", "description", "website_url", "logo_url", "is_active", "display_order"],
    createDefaults: {
      name: "",
      category: "Mortgage",
      description: "",
      website_url: "",
      logo_url: "",
      is_active: true,
      display_order: 10,
    },
    headingKeys: ["name"],
  },
  news: {
    resource: "news",
    title: "News",
    createTitle: "New headline",
    lede: "Headlines you add here appear on Daily News and /news. There is no live feed — only what you publish.",
    createLede: "Add a headline visitors see on the homepage and All News page.",
    listHref: "/studio/news",
    idKey: "id",
    fields: ["title", "source", "url", "image_url", "is_hidden"],
    createDefaults: {
      title: "",
      source: "HomeAtlas",
      url: "",
      image_url: "",
      is_hidden: false,
    },
    headingKeys: ["title"],
  },
};

export function buildSaveBody(row: Record<string, unknown>, fields: string[]) {
  const body: Record<string, unknown> = {};
  for (const field of fields) {
    if (!(field in row)) continue;
    if (field === "display_order") {
      body.display_order = Number(row.display_order) || 0;
    } else if (field === "reviewed_at") {
      const raw = row.reviewed_at;
      body.reviewed_at = raw ? String(raw).slice(0, 10) : null;
    } else if (
      field === "source_url" ||
      field === "website_url" ||
      field === "logo_url" ||
      field === "url" ||
      field === "image_url"
    ) {
      body[field] = row[field] == null ? "" : String(row[field]).trim();
    } else if (field === "is_active" || field === "is_hidden") {
      body[field] = Boolean(row[field]);
    } else {
      body[field] = row[field];
    }
  }
  return body;
}

export function editorialHeading(row: Record<string, unknown>) {
  return String(row.title || row.name || row.city_label || "Untitled");
}

export function requiredCreateFields(resource: EditorialResource): string[] {
  if (resource === "partners") return ["name"];
  if (resource === "news") return ["title", "url"];
  return ["title"];
}
