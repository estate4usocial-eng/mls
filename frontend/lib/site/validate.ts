/**
 * Client-side limits for the site editor. The Django serializer enforces the
 * same rules again on save. Paths match the API field errors.
 */

import {
  CURATED_LISTING_KEYS_MAX,
  isCuratedResultMode,
  normalizeListingKeys,
} from "@/lib/seo/curatedPages";
import { CITY_ORDER_MAX } from "@/lib/home/communityOrder";
import { DEFAULT_FILTER_SCHEMA } from "@/lib/search/filterSchema";
import {
  CURATED_BASEMENT_VALUES,
  BUILDING_OPTIONS,
  OWNERSHIP_OPTIONS,
} from "@/lib/search/listingFilterOptions";
import {
  isHeroCountValue,
  isHeroIntentValue,
  isHeroPriceValue,
  isHeroPropertyTypeValue,
} from "@/lib/site/heroFilters";
import {
  MAX_CUSTOM_SOCIALS,
  SECTION_IDS,
  TESTIMONIALS_MAX,
  type HomepageDocument,
  type SectionId,
} from "@/lib/site/types";
import { parsePostalList } from "@/lib/utils/postal";
import { isSocialIconKey } from "@/lib/content/socialIcons";
import { isLibraryIcon } from "@/lib/icons/library";
import { areaByKey } from "@/lib/constants/areas";
import { LOT_ACRE_OPTIONS, STOREY_OPTIONS, UNIT_FLOOR_OPTIONS, UNIT_OPTIONS } from "@/lib/search/mlsFilters";

const UNIT_FLOOR_VALUES = new Set<string>(UNIT_FLOOR_OPTIONS.map((option) => option.value));
const UNIT_VALUES = new Set<string>(UNIT_OPTIONS.map((option) => option.value));
const LOT_ACRE_VALUES = new Set<string>(LOT_ACRE_OPTIONS.map((option) => option.value));
const STOREY_VALUES = new Set<string>(STOREY_OPTIONS.map((option) => option.value));
const SORT_VALUES = new Set<string>(["newest", "relevance", "price-asc", "price-desc", "beds-desc", "sqft-desc"]);
import { FOOTER_COLUMN_MAX_LINKS } from "@/lib/site/fillDefaults";

export type FieldErrors = Record<string, string>;

const QUICK = new Set(["buy", "rent", "precon", "sell"]);
const TYPES = new Set([
  "detached",
  "semiDetached",
  "semi",
  "condo",
  "townhome",
  "luxury",
  "openHouse",
  // Legacy CMS rows — still accepted so old publishes validate.
  "rental",
]);
const ADVANTAGE = new Set(["mls", "precon", "local", "guidance"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function text(errors: FieldErrors, path: string, value: unknown, max: number, required = true): string {
  if (typeof value !== "string") {
    errors[path] = "Enter text.";
    return "";
  }
  const cleaned = value.includes("\n") ? value.trim() : value.trim().replace(/\s+/g, " ");
  if (required && !cleaned) errors[path] = "This field is required.";
  else if (cleaned.length > max) errors[path] = `Keep this to ${max} characters or fewer so the layout holds.`;
  return cleaned;
}

function link(errors: FieldErrors, path: string, value: unknown, allowEmpty = false): void {
  if (typeof value !== "string") {
    errors[path] = "Enter a link.";
    return;
  }
  const href = value.trim();
  if (!href && allowEmpty) return;
  if (!href) {
    errors[path] = "Enter a link.";
    return;
  }
  if (href.startsWith("/") && !href.startsWith("//") && !href.includes(" ") && !href.includes("\\")) return;
  try {
    const url = new URL(href);
    if (url.protocol === "https:") return;
  } catch {
    /* fall through */
  }
  errors[path] = "Use a site path starting with / or a full https link.";
}

function count(errors: FieldErrors, path: string, value: unknown, min: number, max: number): unknown[] {
  if (!Array.isArray(value) || value.length < min || value.length > max) {
    errors[path] = `Use between ${min} and ${max} items so the row still fits.`;
    return Array.isArray(value) ? value : [];
  }
  return value;
}

function range(errors: FieldErrors, path: string, value: unknown, min: number, max: number): void {
  if (typeof value !== "number" || value < min || value > max) {
    errors[path] = `Use a number from ${min} to ${max}.`;
  }
}

export function validateHomepage(document: HomepageDocument): FieldErrors {
  const errors: FieldErrors = {};
  const seen = new Set<string>();
  for (const section of document.sections) {
    if (!SECTION_IDS.includes(section.id)) {
      errors.sections = "Unknown section.";
      continue;
    }
    if (seen.has(section.id)) errors[`sections.${section.id}`] = "This section is listed twice.";
    seen.add(section.id);
    if (section.id === "hero" && section.visible === false) {
      errors["sections.hero.visible"] = "The hero stays on the page. Hide a section below it instead.";
    }
    validateSection(section.id, section.content, errors);
  }
  if (SECTION_IDS.some((id) => !seen.has(id))) {
    errors.sections = "Every homepage section must be included, even hidden ones.";
  }
  return errors;
}

function validateSection(id: SectionId, content: Record<string, unknown>, errors: FieldErrors): void {
  const path = `sections.${id}`;
  const rail = (withDescription = false) => {
    text(errors, `${path}.eyebrow`, content.eyebrow, 40);
    text(errors, `${path}.title`, content.title, 60);
    text(errors, `${path}.actionLabel`, content.actionLabel, 32);
    link(errors, `${path}.actionHref`, content.actionHref);
    if (withDescription) text(errors, `${path}.description`, content.description, 180);
  };

  if (id === "hero") {
    link(errors, `${path}.imageUrl`, content.imageUrl);
    text(errors, `${path}.imageAlt`, content.imageAlt, 140);
    range(errors, `${path}.focalX`, content.focalX, 0, 100);
    range(errors, `${path}.scrim`, content.scrim, 40, 70);
    text(errors, `${path}.eyebrow`, content.eyebrow, 40);
    text(errors, `${path}.description`, content.description, 220);
    const lines = count(errors, `${path}.lines`, content.lines, 1, 4);
    lines.slice(0, 4).forEach((line, index) => text(errors, `${path}.lines.${index}`, line, 22));
    const accent = content.accentLine;
    if (typeof accent !== "number" || accent < -1 || accent >= Math.max(lines.length, 1)) {
      errors[`${path}.accentLine`] = "Pick one heading line for the gold accent, or none.";
    }
    // Optional so older saved heroes without prompts still validate; the
    // homepage falls back to the defaults when the list is missing.
    if (content.tryPrompts !== undefined) {
      const prompts = count(errors, `${path}.tryPrompts`, content.tryPrompts, 1, 8);
      prompts.slice(0, 8).forEach((prompt, index) =>
        text(errors, `${path}.tryPrompts.${index}`, prompt, 90),
      );
    }
    // Filter dropdowns under the Filters tab — values are locked to shapes the
    // /listings URL parser understands so a bad edit cannot crash search.
    if (content.intents !== undefined) {
      const intents = count(errors, `${path}.intents`, content.intents, 1, 5);
      const seen = new Set<string>();
      intents.forEach((item, index) => {
        const row = isRecord(item) ? item : {};
        const value = typeof row.value === "string" ? row.value.trim() : "";
        text(errors, `${path}.intents.${index}.label`, row.label, 16);
        if (!isHeroIntentValue(value)) {
          errors[`${path}.intents.${index}.value`] = "Value must be buy, rent, sold, precon, or assignment.";
        } else if (seen.has(value)) {
          errors[`${path}.intents.${index}.value`] = "Each intent can only appear once.";
        } else {
          seen.add(value);
        }
      });
    }
    if (content.propertyTypes !== undefined) {
      const types = count(errors, `${path}.propertyTypes`, content.propertyTypes, 1, 8);
      types.forEach((item, index) => {
        const row = isRecord(item) ? item : {};
        text(errors, `${path}.propertyTypes.${index}.label`, row.label, 24);
        const value = typeof row.value === "string" ? row.value.trim() : "";
        if (!isHeroPropertyTypeValue(value) || !value) {
          errors[`${path}.propertyTypes.${index}.value`] =
            "Use Detached, Semi-Detached, Townhome, Condo, or Luxury.";
        }
      });
    }
    for (const key of ["salePrices", "rentPrices"] as const) {
      if (content[key] === undefined) continue;
      const prices = count(errors, `${path}.${key}`, content[key], 1, 10);
      prices.forEach((item, index) => {
        const row = isRecord(item) ? item : {};
        text(errors, `${path}.${key}.${index}.label`, row.label, 28);
        const value = typeof row.value === "string" ? row.value.trim() : "";
        if (!isHeroPriceValue(value)) {
          errors[`${path}.${key}.${index}.value`] =
            "Use min-max like 500000-800000, open-ended like 2000000-, or leave blank for Any.";
        }
      });
    }
    for (const key of ["bedOptions", "bathOptions"] as const) {
      if (content[key] === undefined) continue;
      const options = count(errors, `${path}.${key}`, content[key], 1, 10);
      options.forEach((item, index) => {
        const row = isRecord(item) ? item : {};
        text(errors, `${path}.${key}.${index}.label`, row.label, 20);
        const value = typeof row.value === "string" ? row.value.trim() : "";
        if (!isHeroCountValue(value)) {
          errors[`${path}.${key}.${index}.value`] = "Use a whole number from 1 to 20, or leave blank for Any.";
        }
      });
    }
    return;
  }
  if (id === "quickActions") {
    const items = count(errors, `${path}.items`, content.items, 2, 6);
    items.forEach((item, index) => card(errors, `${path}.items.${index}`, item, QUICK));
    return;
  }
  if (id === "trendingCommunities") {
    rail();
    if (content.cityOrder !== undefined) {
      if (!Array.isArray(content.cityOrder)) {
        errors[`${path}.cityOrder`] = "Choose the cities as a list.";
      } else if (content.cityOrder.length > CITY_ORDER_MAX) {
        errors[`${path}.cityOrder`] = `Choose at most ${CITY_ORDER_MAX} cities.`;
      } else {
        content.cityOrder.forEach((city, index) => text(errors, `${path}.cityOrder.${index}`, city, 60));
      }
    }
    return;
  }
  if (
    id === "newPrecon" ||
    id === "newAssignments" ||
    id === "brokerageListings" ||
    id === "todaysNew"
  ) {
    rail();
    return;
  }
  if (id === "featuredListings" || id === "soldBelow" || id === "profitableInvestments" || id === "blog") {
    rail(true);
    return;
  }
  if (id === "propertyTypes") {
    text(errors, `${path}.title`, content.title, 60);
    const items = count(errors, `${path}.items`, content.items, 2, 6);
    items.forEach((item, index) => {
      const row = isRecord(item) ? item : {};
      if (!TYPES.has(String(row.icon)) && !isLibraryIcon(row.icon)) errors[`${path}.items.${index}.icon`] = "Choose one of the available icons.";
      text(errors, `${path}.items.${index}.label`, row.label, 24);
      link(errors, `${path}.items.${index}.href`, row.href);
    });
    return;
  }
  if (id === "highReturn") {
    rail(true);
    text(errors, `${path}.caption`, content.caption, 160);
    return;
  }
  if (id === "marketDeals") {
    text(errors, `${path}.eyebrow`, content.eyebrow, 40);
    text(errors, `${path}.title`, content.title, 60);
    text(errors, `${path}.caption`, content.caption, 160);
    return;
  }
  if (id === "schools") {
    text(errors, `${path}.eyebrow`, content.eyebrow, 40);
    text(errors, `${path}.title`, content.title, 60);
    text(errors, `${path}.description`, content.description, 160);
    const items = count(errors, `${path}.items`, content.items, 1, 6);
    items.forEach((item, index) => {
      const row = isRecord(item) ? item : {};
      const base = `${path}.items.${index}`;
      text(errors, `${base}.name`, row.name, 60);
      text(errors, `${base}.community`, row.community, 40);
      range(errors, `${base}.rating`, row.rating, 0, 10);
      range(errors, `${base}.listings`, row.listings, 0, 9999);
      link(errors, `${base}.imageUrl`, row.imageUrl);
      text(errors, `${base}.imageAlt`, row.imageAlt, 140);
      link(errors, `${base}.href`, row.href);
    });
    return;
  }
  if (id === "incentives") {
    text(errors, `${path}.eyebrow`, content.eyebrow, 40);
    text(errors, `${path}.title`, content.title, 60);
    text(errors, `${path}.description`, content.description, 220);
    text(errors, `${path}.actionLabel`, content.actionLabel, 32);
    link(errors, `${path}.actionHref`, content.actionHref);
    return;
  }
  if (id === "marketIntelligence" || id === "partners") {
    text(errors, `${path}.eyebrow`, content.eyebrow, 40);
    const title = typeof content.title === "string" ? content.title.trim() : "";
    if (!title) errors[`${path}.title`] = "This field is required.";
    else if (title.split("\n").length > 2 || title.length > 80) {
      errors[`${path}.title`] = "Use at most 2 lines and 80 characters.";
    }
    if (id === "partners") {
      text(errors, `${path}.description`, content.description, 220);
      text(errors, `${path}.actionLabel`, content.actionLabel, 32);
      link(errors, `${path}.actionHref`, content.actionHref);
    }
    return;
  }
  if (id === "neighbourAlerts") {
    text(errors, `${path}.eyebrow`, content.eyebrow, 40);
    const title = typeof content.title === "string" ? content.title.trim() : "";
    if (!title) errors[`${path}.title`] = "This field is required.";
    else if (title.split("\n").length > 2 || title.length > 80) errors[`${path}.title`] = "Use at most 2 lines and 80 characters.";
    text(errors, `${path}.description`, content.description, 280);
    const bullets = count(errors, `${path}.bullets`, content.bullets, 1, 6);
    bullets.forEach((bullet, index) => text(errors, `${path}.bullets.${index}`, bullet, 90));
    text(errors, `${path}.whatsappMessage`, content.whatsappMessage, 180);
    return;
  }
  if (id === "alertsCta") {
    text(errors, `${path}.eyebrow`, content.eyebrow, 40);
    text(errors, `${path}.title`, content.title, 40);
    text(errors, `${path}.description`, content.description, 220);
    const alerts = Array.isArray(content.alerts) ? content.alerts : [];
    const keys = alerts.map((item) => (isRecord(item) ? item.key : ""));
    if (keys.join() !== "newListings,priceChanges,statusUpdates") {
      errors[`${path}.alerts`] = "Keep the three alert types. You can edit their labels.";
    } else {
      alerts.forEach((item, index) => {
        const row = isRecord(item) ? item : {};
        text(errors, `${path}.alerts.${index}.label`, row.label, 28);
        text(errors, `${path}.alerts.${index}.description`, row.description, 80);
      });
    }
    return;
  }
  if (id === "thinkingOfSelling") {
    text(errors, `${path}.eyebrow`, content.eyebrow, 40);
    text(errors, `${path}.title`, content.title, 48);
    text(errors, `${path}.description`, content.description, 220);
    text(errors, `${path}.primaryLabel`, content.primaryLabel, 32);
    link(errors, `${path}.primaryHref`, content.primaryHref);
    text(errors, `${path}.secondaryLabel`, content.secondaryLabel, 32);
    link(errors, `${path}.secondaryHref`, content.secondaryHref);
    link(errors, `${path}.imageUrl`, content.imageUrl);
    text(errors, `${path}.imageAlt`, content.imageAlt, 140);
    return;
  }
  if (id === "whyHomeAtlas") {
    text(errors, `${path}.eyebrow`, content.eyebrow, 40);
    text(errors, `${path}.title`, content.title, 48);
    const items = count(errors, `${path}.items`, content.items, 2, 6);
    items.forEach((item, index) => {
      const row = isRecord(item) ? item : {};
      if (!ADVANTAGE.has(String(row.icon)) && !isLibraryIcon(row.icon)) errors[`${path}.items.${index}.icon`] = "Choose one of the available icons.";
      text(errors, `${path}.items.${index}.title`, row.title, 40);
      text(errors, `${path}.items.${index}.description`, row.description, 140);
    });
    return;
  }
  if (id === "research") {
    text(errors, `${path}.eyebrow`, content.eyebrow, 40);
    text(errors, `${path}.title`, content.title, 48);
    text(errors, `${path}.description`, content.description, 160);
    const items = count(errors, `${path}.items`, content.items, 1, 4);
    items.forEach((item, index) => imageCard(errors, `${path}.items.${index}`, item));
    return;
  }
  if (id === "howItWorks") {
    text(errors, `${path}.eyebrow`, content.eyebrow, 40);
    text(errors, `${path}.title`, content.title, 40);
    text(errors, `${path}.description`, content.description, 220);
    text(errors, `${path}.whatsappMessage`, content.whatsappMessage, 180);
    text(errors, `${path}.insightsLabel`, content.insightsLabel, 40);
    link(errors, `${path}.insightsHref`, content.insightsHref);
    const steps = count(errors, `${path}.steps`, content.steps, 2, 4);
    steps.forEach((step, index) => {
      const row = isRecord(step) ? step : {};
      text(errors, `${path}.steps.${index}.title`, row.title, 70);
      text(errors, `${path}.steps.${index}.description`, row.description, 180);
    });
    return;
  }
  if (id === "dailyNews") {
    rail(true);
    text(errors, `${path}.newsletterTitle`, content.newsletterTitle, 70);
    text(errors, `${path}.newsletterDescription`, content.newsletterDescription, 160);
    return;
  }
  if (id === "resources") {
    text(errors, `${path}.eyebrow`, content.eyebrow, 40);
    text(errors, `${path}.title`, content.title, 48);
    text(errors, `${path}.actionLabel`, content.actionLabel, 32);
    link(errors, `${path}.actionHref`, content.actionHref);
    const items = count(errors, `${path}.items`, content.items, 1, 6);
    items.forEach((item, index) => {
      const row = isRecord(item) ? item : {};
      const base = `${path}.items.${index}`;
      text(errors, `${base}.tag`, row.tag, 16);
      text(errors, `${base}.title`, row.title, 48);
      text(errors, `${base}.description`, row.description, 140);
      link(errors, `${base}.href`, row.href);
    });
    return;
  }
  text(errors, `${path}.eyebrow`, content.eyebrow, 40);
  text(errors, `${path}.title`, content.title, 48);
}

function card(errors: FieldErrors, path: string, item: unknown, icons: Set<string>): void {
  const row = isRecord(item) ? item : {};
  if (!icons.has(String(row.icon)) && !isLibraryIcon(row.icon)) errors[`${path}.icon`] = "Choose one of the available icons.";
  text(errors, `${path}.label`, row.label, 24);
  text(errors, `${path}.description`, row.description, 48);
  link(errors, `${path}.href`, row.href);
}

function imageCard(errors: FieldErrors, path: string, item: unknown): void {
  const row = isRecord(item) ? item : {};
  text(errors, `${path}.title`, row.title, 40);
  text(errors, `${path}.description`, row.description, 140);
  link(errors, `${path}.imageUrl`, row.imageUrl);
  text(errors, `${path}.imageAlt`, row.imageAlt, 140);
  link(errors, `${path}.href`, row.href);
}

export function validateChrome(document: unknown): FieldErrors {
  const errors: FieldErrors = {};
  if (!isRecord(document)) return { "": "The document must be an object." };
  const announcement = isRecord(document.announcement) ? document.announcement : {};
  const items = count(errors, "announcement.items", announcement.items, 1, 6);
  items.forEach((item, index) => {
    const row = isRecord(item) ? item : {};
    text(errors, `announcement.items.${index}.text`, row.text, 90);
    const label = typeof row.label === "string" ? row.label.trim() : "";
    const href = typeof row.href === "string" ? row.href.trim() : "";
    if (label.length > 28) errors[`announcement.items.${index}.label`] = "Keep this to 28 characters or fewer so the layout holds.";
    if (Boolean(label) !== Boolean(href)) {
      errors[`announcement.items.${index}`] = "A link needs both a label and an address, or leave both blank.";
    } else if (href) link(errors, `announcement.items.${index}.href`, href);
  });
  const nav = isRecord(document.nav) ? document.nav : {};
  const links = count(errors, "nav.links", nav.links, 2, 12);
  links.forEach((item, index) => pair(errors, `nav.links.${index}`, item, 24));
  text(errors, "nav.ctaLabel", nav.ctaLabel, 28);
  link(errors, "nav.ctaHref", nav.ctaHref);
  const footer = isRecord(document.footer) ? document.footer : {};
  text(errors, "footer.bannerEyebrow", footer.bannerEyebrow, 40);
  text(errors, "footer.bannerHeading", footer.bannerHeading, 80);
  text(errors, "footer.bannerLabel", footer.bannerLabel, 32);
  // bannerHref is unused — the banner button opens the enquiry form.
  text(errors, "footer.blurb", footer.blurb, 280);
  const socials = Array.isArray(footer.socials) ? footer.socials : [];
  const customSocials = socials.filter((item) => isRecord(item) && item.network === "custom").length;
  if (customSocials > MAX_CUSTOM_SOCIALS) errors["footer.socials"] = `Add at most ${MAX_CUSTOM_SOCIALS} other social links.`;
  socials.forEach((item, index) => {
    const row = isRecord(item) ? item : {};
    const href = typeof row.href === "string" ? row.href.trim() : "";
    if (row.network === "custom") {
      const label = typeof row.label === "string" ? row.label.trim() : "";
      if (!label) errors[`footer.socials.${index}.label`] = "Name this link, e.g. TikTok.";
      else if (label.length > 30) errors[`footer.socials.${index}.label`] = "Keep the name to 30 characters or fewer.";
      if (!href) errors[`footer.socials.${index}.href`] = "Enter the profile link.";
      const icon = typeof row.icon === "string" ? row.icon.trim() : "";
      if (icon && !isSocialIconKey(icon) && !isLibraryIcon(icon) && !icon.startsWith("https://")) {
        errors[`footer.socials.${index}.icon`] = "Pick an icon from the list or upload one.";
      } else if (icon.length > 300) {
        errors[`footer.socials.${index}.icon`] = "This icon link is too long.";
      }
    }
    if (href && !href.startsWith("https://")) errors[`footer.socials.${index}.href`] = "Social links must start with https://.";
  });
  const columns = count(errors, "footer.columns", footer.columns, 1, 4);
  columns.forEach((column, index) => {
    const row = isRecord(column) ? column : {};
    text(errors, `footer.columns.${index}.heading`, row.heading, 24);
    const columnLinks = count(errors, `footer.columns.${index}.links`, row.links, 1, FOOTER_COLUMN_MAX_LINKS);
    columnLinks.forEach((item, linkIndex) => pair(errors, `footer.columns.${index}.links.${linkIndex}`, item, 40));
  });
  const contact = isRecord(document.contact) ? document.contact : {};
  const digits = String(contact.whatsapp ?? "").replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) {
    errors["contact.whatsapp"] = "Enter a WhatsApp number with country code, digits only.";
  }
  optionalText(errors, "contact.name", contact.name, 80);
  optionalText(errors, "contact.title", contact.title, 80);
  optionalText(errors, "contact.brokerage", contact.brokerage, 120);
  optionalText(errors, "contact.address", contact.address, 160);
  optionalText(errors, "contact.brokerageLogoAlt", contact.brokerageLogoAlt, 140);
  if (typeof contact.brokerageLogoUrl === "string" && contact.brokerageLogoUrl.trim()) {
    link(errors, "contact.brokerageLogoUrl", contact.brokerageLogoUrl);
    if (typeof contact.brokerageLogoAlt === "string" && !contact.brokerageLogoAlt.trim()) {
      errors["contact.brokerageLogoAlt"] = "Describe the logo for people who cannot see it.";
    }
  }
  if (typeof contact.email === "string" && contact.email.trim()) {
    const email = contact.email.trim();
    if (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors["contact.email"] = "Enter a valid email address.";
    }
  }
  if (typeof contact.mapUrl === "string" && contact.mapUrl.trim()) link(errors, "contact.mapUrl", contact.mapUrl);
  detailRows(errors, "contact.phones", contact.phones, 2, [
    ["label", 24],
    ["display", 40],
  ]);
  detailRows(errors, "contact.hours", contact.hours, 4, [
    ["days", 40],
    ["hours", 40],
  ]);
  validateTestimonials(errors, document.testimonials);
  return errors;
}

/** Mirrors the backend's `_testimonials`; a missing block is fine (older publishes). */
function validateTestimonials(errors: FieldErrors, value: unknown): void {
  if (value === undefined || value === null) return;
  const block = isRecord(value) ? value : {};
  text(errors, "testimonials.eyebrow", block.eyebrow, 40);
  text(errors, "testimonials.heading", block.heading, 80);
  const items = Array.isArray(block.items) ? block.items : [];
  if (items.length > TESTIMONIALS_MAX) {
    errors["testimonials.items"] = `Use at most ${TESTIMONIALS_MAX} reviews.`;
  }
  items.forEach((item, index) => {
    const row = isRecord(item) ? item : {};
    const path = `testimonials.items.${index}`;
    text(errors, `${path}.quote`, row.quote, 400);
    text(errors, `${path}.name`, row.name, 60);
    optionalText(errors, `${path}.detail`, row.detail, 80);
    optionalText(errors, `${path}.source`, row.source, 40);
    const rating = row.rating ?? 0;
    if (typeof rating !== "number" || !Number.isInteger(rating) || rating < 0 || rating > 5) {
      errors[`${path}.rating`] = "Choose 0 to 5 stars.";
    }
    if (typeof row.photoUrl === "string" && row.photoUrl.trim()) link(errors, `${path}.photoUrl`, row.photoUrl);
  });
}

function pair(errors: FieldErrors, path: string, item: unknown, labelMax: number): void {
  const row = isRecord(item) ? item : {};
  text(errors, `${path}.label`, row.label, labelMax);
  link(errors, `${path}.href`, row.href);
}

function optionalText(errors: FieldErrors, path: string, value: unknown, max: number): void {
  if (value == null || value === "") return;
  text(errors, path, value, max, false);
}

function detailRows(
  errors: FieldErrors,
  path: string,
  value: unknown,
  maxRows: number,
  fields: Array<[string, number]>,
): void {
  if (value == null) return;
  if (!Array.isArray(value)) {
    errors[path] = "Add the rows for this section.";
    return;
  }
  if (value.length > maxRows) errors[path] = `Use at most ${maxRows} rows.`;
  value.slice(0, maxRows).forEach((item, index) => {
    const row = isRecord(item) ? item : {};
    const filled = fields.map(([key]) => (typeof row[key] === "string" ? row[key].trim() : ""));
    if (filled.every((part) => !part)) return;
    if (filled.some((part) => !part)) {
      errors[`${path}.${index}`] = "Fill in every part of the row, or leave the whole row blank.";
    }
    fields.forEach(([key, max], fieldIndex) => {
      if (!filled[fieldIndex]) return;
      text(errors, `${path}.${index}.${key}`, row[key], max);
    });
  });
}

export function validateSeo(document: unknown): FieldErrors {
  const errors: FieldErrors = {};
  if (!isRecord(document)) return { "": "The document must be an object." };
  text(errors, "title", document.title, 70);
  text(errors, "description", document.description, 160);
  const image = typeof document.shareImageUrl === "string" ? document.shareImageUrl.trim() : "";
  const alt = typeof document.shareImageAlt === "string" ? document.shareImageAlt.trim() : "";
  if (image) {
    link(errors, "shareImageUrl", image);
    text(errors, "shareImageAlt", alt, 140);
  } else if (alt) {
    errors.shareImageAlt = "Add an image before alt text, or clear the alt text.";
  }
  return errors;
}

const CURATED_GROUP_SET = new Set(["Deals", "By price", "By type", "Rentals", "By city"]);
const CURATED_TYPE_SET = new Set(["Detached", "Semi-Detached", "Townhome", "Condo", "Luxury"]);
const CURATED_TRANSACTION_SET = new Set(["sale", "rent", "sold", "precon", "assignment"]);
/** MLS, precon and assignment ownership titles (the editor offers per transaction). */
const CURATED_OWNERSHIP_SET = new Set<string>([
  ...OWNERSHIP_OPTIONS,
  ...DEFAULT_FILTER_SCHEMA.option_sets.precon_ownership_titles,
  ...DEFAULT_FILTER_SCHEMA.option_sets.assignment_ownership_titles,
  // Pre-construction's older "Condo" (now "Condominium"); pages saved with it still filter the same.
  "Condo",
]);
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MLS_KEY_RE = /^[A-Z0-9][A-Z0-9._-]{2,39}$/i;

export function validateCurated(document: unknown): FieldErrors {
  const errors: FieldErrors = {};
  if (!isRecord(document)) return { "": "The document must be an object." };
  if (!Array.isArray(document.pages)) {
    errors.pages = "Pages must be a list.";
    return errors;
  }
  if (document.pages.length > 80) errors.pages = "Keep this to 80 searches or fewer.";
  const seen = new Set<string>();
  document.pages.forEach((item, index) => {
    const path = `pages.${index}`;
    const row = isRecord(item) ? item : {};
    const slug = text(errors, `${path}.slug`, row.slug, 80);
    if (slug && !SLUG_RE.test(slug)) {
      errors[`${path}.slug`] = "Use lowercase letters, numbers, and hyphens only.";
    }
    if (slug) {
      if (seen.has(slug)) errors[`${path}.slug`] = "Each slug must be unique.";
      seen.add(slug);
    }
    text(errors, `${path}.label`, row.label, 60);
    text(errors, `${path}.h1`, row.h1, 100);
    text(errors, `${path}.description`, row.description, 240);
    if (!CURATED_GROUP_SET.has(String(row.group ?? ""))) {
      errors[`${path}.group`] = "Pick a group.";
    }
    const query = isRecord(row.query) ? row.query : {};
    if (
      query.transaction != null &&
      query.transaction !== "" &&
      !CURATED_TRANSACTION_SET.has(String(query.transaction))
    ) {
      errors[`${path}.query.transaction`] = "Choose a transaction type.";
    }
    if (query.type != null && query.type !== "" && !CURATED_TYPE_SET.has(String(query.type))) {
      errors[`${path}.query.type`] = "Pick a property type.";
    }
    for (const key of [
      "priceMin",
      "priceMax",
      "bedsMin",
      "bedsPlusMin",
      "bathsMin",
      "sqftMin",
      "sqftMax",
      "yearBuiltMin",
      "yearBuiltMax",
      "garagesMin",
      "storiesMin",
      "storiesMax",
      "feeMin",
      "feeMax",
      "soldWithinDays",
      "lotSizeMin",
      "lotSizeMax",
      "occupancyYearMin",
      "occupancyYearMax",
      "preconPropertyId",
    ] as const) {
      const value = query[key];
      if (value == null || value === "") continue;
      const n = Number(value);
      if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) {
        errors[`${path}.query.${key}`] = "Enter a whole number.";
      }
    }
    // Year-built range: four-digit years, From not after To.
    for (const key of ["yearBuiltMin", "yearBuiltMax"] as const) {
      const value = query[key];
      if (value == null || value === "" || errors[`${path}.query.${key}`]) continue;
      const year = Number(value);
      if (year < 1800 || year > 2100) {
        errors[`${path}.query.${key}`] = "Enter a year between 1800 and 2100.";
      }
    }
    if (
      query.yearBuiltMin != null &&
      query.yearBuiltMin !== "" &&
      query.yearBuiltMax != null &&
      query.yearBuiltMax !== "" &&
      !errors[`${path}.query.yearBuiltMin`] &&
      !errors[`${path}.query.yearBuiltMax`] &&
      Number(query.yearBuiltMin) > Number(query.yearBuiltMax)
    ) {
      errors[`${path}.query.yearBuiltMax`] = "Must be the same as or after the From year.";
    }
    const basementRaw: unknown = query.basement;
    const basementItems = (Array.isArray(basementRaw) ? basementRaw : [basementRaw])
      .flatMap((item) => (typeof item === "string" ? item.split(",") : [item]))
      .filter((item) => item != null && item !== "");
    if (basementItems.some((item) => !CURATED_BASEMENT_VALUES.has(String(item).trim().toLowerCase()))) {
      errors[`${path}.query.basement`] = "Pick a basement option.";
    }
    if (
      query.buildingType != null &&
      query.buildingType !== "" &&
      !(BUILDING_OPTIONS as readonly string[]).includes(String(query.buildingType))
    ) {
      errors[`${path}.query.buildingType`] = "Pick a building type.";
    }
    if (
      query.ownership != null &&
      query.ownership !== "" &&
      !CURATED_OWNERSHIP_SET.has(String(query.ownership))
    ) {
      errors[`${path}.query.ownership`] = "Pick an ownership type.";
    }
    if (query.area != null && query.area !== "" && !areaByKey(String(query.area))) {
      errors[`${path}.query.area`] = "Pick a region.";
    }
    if (query.listedSince != null && query.listedSince !== "") {
      if (typeof query.listedSince !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(query.listedSince)) {
        errors[`${path}.query.listedSince`] = "Use a YYYY-MM-DD date.";
      }
    }
    // Sold date range (sold pages), as on the public filter sheet.
    for (const key of ["soldFrom", "soldTo"] as const) {
      const value = query[key];
      if (value == null || value === "") continue;
      if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        errors[`${path}.query.${key}`] = "Use a YYYY-MM-DD date.";
      }
    }
    if (
      typeof query.soldFrom === "string" &&
      typeof query.soldTo === "string" &&
      query.soldFrom &&
      query.soldTo &&
      !errors[`${path}.query.soldFrom`] &&
      !errors[`${path}.query.soldTo`] &&
      query.soldFrom > query.soldTo
    ) {
      errors[`${path}.query.soldTo`] = "Pick a date after From.";
    }
    // Multi-choice MLS chips: every value must be one the sheet offers.
    for (const [key, allowed] of [
      ["unitFloors", UNIT_FLOOR_VALUES],
      ["units", UNIT_VALUES],
      ["lotAcres", LOT_ACRE_VALUES],
      ["storeys", STOREY_VALUES],
    ] as const) {
      const raw: unknown = query[key];
      if (raw == null || raw === "") continue;
      const items = Array.isArray(raw) ? raw : [raw];
      if (items.some((item) => typeof item !== "string" || !allowed.has(item))) {
        errors[`${path}.query.${key}`] = "Pick one of the listed options.";
      }
    }
    if (query.sort != null && query.sort !== "" && !SORT_VALUES.has(String(query.sort))) {
      errors[`${path}.query.sort`] = "Pick one of the listed options.";
    }
    if (query.postalCodes != null && query.postalCodes !== "") {
      const raw =
        Array.isArray(query.postalCodes)
          ? query.postalCodes.filter((code): code is string => typeof code === "string").join(",")
          : String(query.postalCodes);
      const { invalid } = parsePostalList(raw);
      if (invalid.length) {
        errors[`${path}.query.postalCodes`] = `Invalid postal code: ${invalid[0]}`;
      }
    }
    if (Array.isArray(query.keywords)) {
      if (query.keywords.length > 20) errors[`${path}.query.keywords`] = "Use at most 20 keyword phrases.";
      query.keywords.forEach((word, wordIndex) => {
        if (typeof word !== "string" || !word.trim()) return;
        if (word.trim().length > 80) {
          errors[`${path}.query.keywords.${wordIndex}`] = "Keep each keyword to 80 characters or fewer.";
        }
      });
    } else if (query.keywords != null && query.keywords !== "") {
      errors[`${path}.query.keywords`] = "Keywords must be a list.";
    }

    const listingKeysRaw = row.listingKeys ?? row.listing_keys;
    if (row.resultMode != null && !isCuratedResultMode(row.resultMode)) {
      errors[`${path}.resultMode`] = "Pick how this search chooses its homes.";
    }
    const wantsPins = row.resultMode === "pins" || row.resultMode === "both";
    if (wantsPins && (listingKeysRaw == null || listingKeysRaw === "")) {
      errors[`${path}.listingKeys`] = "Add at least one MLS® number, or switch to Filter search.";
    }
    if (listingKeysRaw != null && listingKeysRaw !== "") {
      const keys = normalizeListingKeys(listingKeysRaw);
      if (keys.length === 0) {
        errors[`${path}.listingKeys`] = "Add at least one MLS® number, or switch to Filter search.";
      } else if (keys.length > CURATED_LISTING_KEYS_MAX) {
        errors[`${path}.listingKeys`] = `Pin at most ${CURATED_LISTING_KEYS_MAX} MLS® numbers.`;
      } else {
        for (const key of keys) {
          if (!MLS_KEY_RE.test(key)) {
            errors[`${path}.listingKeys`] = `"${key}" does not look like an MLS® number.`;
            break;
          }
        }
      }
    }
  });
  return errors;
}

export function firstError(errors: FieldErrors): string | null {
  const message = Object.values(errors)[0];
  return message ?? null;
}
