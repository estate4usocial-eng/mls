"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { StudioSelect } from "@/components/studio/StudioSelect";
import { NumberBadge } from "@/components/studio/ui";
import { ImageControl, TextControl } from "@/components/studio/site/fields";
import { builtInIconsFor } from "@/components/studio/site/iconBuiltIns";
import { TileRulesEditor } from "@/components/studio/site/TileRulesEditor";
import { IconPicker } from "@/components/studio/ui/IconPicker";
import { Switch } from "@/components/ui/Switch";
import { MAX_PROPERTY_TILES } from "@/lib/site/propertyTiles";
import type { FieldErrors } from "@/lib/site/validate";
import { cn } from "@/lib/utils/cn";

const LABELS: Record<string, string> = {
  eyebrow: "Small label above the heading",
  title: "Heading",
  description: "Description",
  caption: "Caption",
  imageUrl: "Image",
  imageAlt: "Image description",
  focalX: "Photo focus",
  scrim: "Dark overlay",
  accentLine: "Gold accent line",
  lines: "Heading lines",
  tryPrompts: "AI “Try” prompts",
  intents: "Transaction type labels",
  propertyTypes: "Property type dropdown",
  salePrices: "Sale price ranges",
  rentPrices: "Rent price ranges",
  bedOptions: "Bedroom dropdown",
  bathOptions: "Bathroom dropdown",
  actionLabel: "Button label",
  actionHref: "Button link",
  useAutomaticDescription: "Let the site describe the rail from the listings it actually shows",
  whatsapp: "WhatsApp number",
  whatsappMessage: "WhatsApp message",
  ctaLabel: "Button label",
  ctaHref: "Button link",
  bannerEyebrow: "Banner eyebrow",
  bannerHeading: "Banner heading",
  bannerLabel: "Banner button",
  blurb: "Short description",
  newsletterTitle: "Newsletter heading",
  newsletterDescription: "Newsletter description",
  insightsLabel: "Insights link label",
  insightsHref: "Insights link",
  primaryLabel: "Primary button",
  primaryHref: "Primary link",
  secondaryLabel: "Secondary button",
  secondaryHref: "Secondary link",
  shareImageUrl: "Share image",
  shareImageAlt: "Share image description",
  display_order: "Position",
  value: "Value (do not invent new codes)",
};

/** The homepage's property type cards, whose links are searches. */
const PROPERTY_TILES = "sections.propertyTypes.items";

const HINTS: Record<string, string> = {
  href: "A page on this site, such as /listings, or a full https link.",
  actionHref: "A page on this site, such as /listings, or a full https link.",
  ctaHref: "A page on this site, such as /home-evaluation.",
  bannerLabel: "Button text visitors see. Opens the buyer enquiry form.",
  whatsapp: "Digits with the country code. Example: 14168214200.",
  focalX: "0 keeps the left side of the photo. 100 keeps the right side.",
  scrim: "A higher number darkens the photo so the heading stays easy to read.",
  imageAlt: "Say what is in the photo. Required.",
  lines: "Each line is one row of the heading. Keep it short.",
  tryPrompts: "Example searches shown under the AI box. Visitors can tap one to run it.",
  intents: "Only change the Label visitors see. Value must stay buy, rent, sold, precon, or assignment. Missing ones are added on the website automatically.",
  propertyTypes: "Label is free text. Value must be Detached, Semi-Detached, Townhome, Condo, or Luxury.",
  salePrices: "Label is free text. Value is min-max dollars, e.g. 500000-800000, or 2000000- for open-ended.",
  rentPrices: "Same as sale prices, but monthly rent amounts.",
  bedOptions: "Label is free text. Value is a number (1–20) or blank for Any.",
  bathOptions: "Label is free text. Value is a number (1–20) or blank for Any.",
  value: "This drives the listings URL. Wrong values are rejected on save.",
};

const LIST_NOUN: Record<string, string> = {
  lines: "Heading line",
  tryPrompts: "Try prompt",
  links: "Link",
  items: "Card",
  columns: "Column",
  steps: "Step",
  socials: "Social link",
  bullets: "Point",
  cards: "Card",
  alerts: "Alert",
  intents: "Intent",
  propertyTypes: "Property type",
  salePrices: "Sale price",
  rentPrices: "Rent price",
  bedOptions: "Bedroom option",
  bathOptions: "Bathroom option",
};

const MAX: Record<string, number> = {
  eyebrow: 40,
  title: 80,
  description: 280,
  caption: 160,
  label: 40,
  text: 90,
  href: 300,
  blurb: 280,
  lines: 22,
  tryPrompts: 90,
  name: 60,
  tag: 16,
  imageAlt: 140,
  shareImageAlt: 140,
  whatsappMessage: 180,
  newsletterTitle: 70,
  newsletterDescription: 160,
};

function labelFor(key: string): string {
  if (LABELS[key]) return LABELS[key];
  return key.replace(/([A-Z])/g, " $1").replace(/^./, (char) => char.toUpperCase());
}

const MULTILINE = new Set(["description", "blurb", "title", "whatsappMessage"]);

/** Fields that take the full row; short ones pair up two per row on wide containers. */
function isWide(key: string, value: unknown, path: string): boolean {
  if (Array.isArray(value) || (value && typeof value === "object")) return true;
  if (typeof value === "boolean") return true;
  if (key === "imageUrl" || key === "shareImageUrl") return true;
  if (key === "href" && path.startsWith(PROPERTY_TILES)) return true;
  if (typeof value === "string" && MULTILINE.has(key)) return true;
  return false;
}

function maxFor(key: string): number {
  return MAX[key] ?? (key.endsWith("Href") || key.endsWith("Url") ? 300 : 180);
}

export function TreeForm({
  value,
  path,
  errors,
  onChange,
}: {
  value: unknown;
  path: string;
  errors: FieldErrors;
  onChange: (next: unknown) => void;
}) {
  if (Array.isArray(value)) {
    return (
      <ListEditor value={value} path={path} errors={errors} onChange={onChange} />
    );
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    // Stable field order so hero prompts stay near the heading fields.
    const preferred = [
      "imageUrl",
      "imageAlt",
      "focalX",
      "scrim",
      "eyebrow",
      "lines",
      "accentLine",
      "description",
      "tryPrompts",
      "intents",
      "propertyTypes",
      "salePrices",
      "rentPrices",
      "bedOptions",
      "bathOptions",
      "title",
      "caption",
      "items",
      "actionLabel",
      "actionHref",
    ];
    const keys = [
      ...preferred.filter((key) => key in record && key !== "id"),
      ...Object.keys(record).filter((key) => key !== "id" && !preferred.includes(key)),
    ];
    const renderField = (key: string): ReactNode => {
      const child = path ? `${path}.${key}` : key;
      if (key === "imageUrl" && typeof record.imageAlt === "string") {
        return (
          <ImageControl
            key={key}
            label={labelFor(key)}
            url={String(record.imageUrl ?? "")}
            alt={String(record.imageAlt ?? "")}
            role={path.endsWith("hero") ? "hero" : "section"}
            error={errors[child]}
            altError={errors[`${path}.imageAlt`]}
            onChange={(next) => onChange({ ...record, imageUrl: next.url, imageAlt: next.alt })}
          />
        );
      }
      if (key === "shareImageUrl") {
        return (
          <ImageControl
            key={key}
            label="Share image"
            url={String(record.shareImageUrl ?? "")}
            alt={String(record.shareImageAlt ?? "")}
            role="section"
            error={errors.shareImageUrl}
            altError={errors.shareImageAlt}
            onChange={(next) => onChange({ ...record, shareImageUrl: next.url, shareImageAlt: next.alt })}
          />
        );
      }
      return (
        <FieldEditor
          key={key}
          name={key}
          value={record[key]}
          path={child}
          errors={errors}
          onChange={(next) => onChange({ ...record, [key]: next })}
        />
      );
    };
    return (
      <div className="@container">
        <div className="grid grid-cols-1 gap-x-4 gap-y-5 @lg:grid-cols-2">
          {keys.map((key) => {
            if (key === "imageAlt" || key === "shareImageAlt") return null;
            return (
              <div key={key} className={cn("min-w-0", isWide(key, record[key], path) && "@lg:col-span-2")}>
                {renderField(key)}
              </div>
            );
          })}
        </div>
      </div>
    );
  }
  return null;
}

function FieldEditor({
  name,
  value,
  path,
  errors,
  onChange,
}: {
  name: string;
  value: unknown;
  path: string;
  errors: FieldErrors;
  onChange: (next: unknown) => void;
}) {
  if (typeof value === "boolean") {
    return (
      <label className="flex cursor-pointer items-center justify-between gap-4 rounded-[10px] border border-studio-line bg-studio-soft px-4 py-3 transition-colors hover:border-studio-input">
        <span className="text-small font-medium text-studio-ink">{labelFor(name)}</span>
        <Switch aria-label={labelFor(name)} checked={value} onCheckedChange={onChange} />
      </label>
    );
  }
  if (typeof value === "number") {
    if (name === "focalX" || name === "scrim") {
      const min = name === "scrim" ? 40 : 0;
      const max = name === "scrim" ? 70 : 100;
      return (
        <label className="block rounded-[10px] border border-studio-line bg-studio-soft px-4 py-3 text-small font-medium text-studio-ink">
          <span className="flex items-center justify-between gap-3">
            {labelFor(name)}
            <span className="rounded-md bg-white px-2 py-0.5 text-caption font-semibold tabular-nums text-studio-ink-soft shadow-studio">{value}</span>
          </span>
          <input
            type="range"
            min={min}
            max={max}
            value={value}
            onChange={(event) => onChange(Number(event.target.value))}
            className="mt-3 w-full accent-studio-ink"
          />
          <span className="flex justify-between text-[0.6875rem] font-normal tabular-nums text-studio-subtle" aria-hidden>
            <span>{min}</span>
            <span>{max}</span>
          </span>
          {HINTS[name] && <span className="mt-1 block font-normal text-caption text-studio-muted">{HINTS[name]}</span>}
          {errors[path] && <span className="mt-1 block text-caption text-studio-danger">{errors[path]}</span>}
        </label>
      );
    }
    return (
      <TextControl
        label={labelFor(name)}
        value={String(value)}
        max={8}
        error={errors[path]}
        onChange={(next) => onChange(next === "" ? 0 : Number(next))}
      />
    );
  }
  if (typeof value === "string") {
    if (name === "icon") {
      return (
        <IconPicker
          value={value}
          onChange={onChange}
          builtIns={builtInIconsFor(path)}
          error={errors[path]}
          hint="Pick one of this section's icons or any icon from the library."
        />
      );
    }
    if (name === "network") {
      return (
        <label className="block text-small font-medium text-studio-ink">
          Network
          <StudioSelect
            className="mt-1.5"
            value={value}
            onChange={(event) => onChange(event.target.value)}
          >
            <option value="facebook">Facebook</option>
            <option value="instagram">Instagram</option>
            <option value="youtube">YouTube</option>
            <option value="x">X</option>
            <option value="linkedin">LinkedIn</option>
          </StudioSelect>
        </label>
      );
    }
    if (name === "href" && path.startsWith(PROPERTY_TILES)) {
      return (
        <div className="@container space-y-4">
          <TileRulesEditor href={value} onChange={onChange} />
          <TextControl
            id={path}
            label="Link (fills in from the rules)"
            value={value}
            max={Infinity}
            error={errors[path]}
            hint="Any length. Or paste any /listings search link to use its filters."
            // A link copied from this site's address bar becomes a site path.
            onChange={(next) =>
              onChange(next.startsWith(`${window.location.origin}/`) ? next.slice(window.location.origin.length) : next)
            }
          />
        </div>
      );
    }
    const multiline = MULTILINE.has(name);
    return (
      <TextControl
        label={labelFor(name)}
        value={value}
        max={name === "title" && value.includes("\n") ? 80 : maxFor(name)}
        error={errors[path]}
        multiline={multiline}
        hint={HINTS[name] || (name === "title" ? "One or two short lines." : undefined)}
        onChange={onChange}
      />
    );
  }
  return <TreeForm value={value} path={path} errors={errors} onChange={onChange} />;
}

function ListEditor({
  value,
  path,
  errors,
  onChange,
}: {
  value: unknown[];
  path: string;
  errors: FieldErrors;
  onChange: (next: unknown[]) => void;
}) {
  const noun = nounFor(path);
  const setItem = (index: number, next: unknown) =>
    onChange(value.map((entry, itemIndex) => (itemIndex === index ? next : entry)));
  const remove = (index: number) => onChange(value.filter((_, itemIndex) => itemIndex !== index));

  return (
    <div className="space-y-2.5">
      {errors[path] && <p className="text-caption text-studio-danger">{errors[path]}</p>}
      {value.length > 0 ? (
        <ol className="space-y-2.5">
          {value.map((item, index) => {
            const label = itemHeading(item, path, index);
            const controls = (
              <RowControls
                label={label}
                first={index === 0}
                last={index === value.length - 1}
                onUp={() => move(value, index, -1, onChange)}
                onDown={() => move(value, index, 1, onChange)}
                onRemove={() => remove(index)}
              />
            );
            if (typeof item === "string") {
              return (
                <li key={index} className="flex items-start gap-3 rounded-[10px] border border-studio-line bg-studio-soft p-3">
                  <NumberBadge value={index + 1} className="mt-8" />
                  <div className="min-w-0 flex-1">
                    <TextControl
                      label={
                        path.endsWith("lines")
                          ? "Line"
                          : path.endsWith("tryPrompts")
                            ? "Prompt"
                            : "Text"
                      }
                      value={item}
                      max={
                        path.endsWith("lines")
                          ? 22
                          : path.endsWith("tryPrompts")
                            ? 90
                            : maxFor("text")
                      }
                      error={errors[`${path}.${index}`]}
                      onChange={(next) => setItem(index, next)}
                    />
                  </div>
                  <div className="mt-7 shrink-0">{controls}</div>
                </li>
              );
            }
            const preview = itemPreview(item);
            return (
              <li key={index} className="overflow-hidden rounded-[10px] border border-studio-line bg-studio-soft">
                <div className="flex items-center gap-3 border-b border-studio-line-soft bg-white/60 px-3 py-2.5">
                  <NumberBadge value={index + 1} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-small font-semibold text-studio-ink">{label}</p>
                    {preview ? <p className="truncate text-caption text-studio-muted">{preview}</p> : null}
                  </div>
                  {controls}
                </div>
                <div className="p-3 sm:p-4">
                  <TreeForm
                    value={item}
                    path={`${path}.${index}`}
                    errors={errors}
                    onChange={(next) => setItem(index, next)}
                  />
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="rounded-[10px] border border-dashed border-studio-input bg-studio-soft px-4 py-5 text-center text-caption text-studio-muted">
          No {noun.toLowerCase()}s yet.
        </p>
      )}
      <button
        type="button"
        disabled={path === PROPERTY_TILES && value.length >= MAX_PROPERTY_TILES}
        className="flex w-full items-center justify-center gap-2 rounded-[10px] border border-dashed border-studio-input bg-white px-4 py-3 text-small font-semibold text-studio-ink-soft transition-colors hover:border-studio-ink hover:bg-studio-hover hover:text-studio-ink disabled:pointer-events-none disabled:opacity-50"
        onClick={() => onChange([...value, blankLike(value[0])])}
      >
        <Plus className="h-4 w-4" aria-hidden />
        Add {noun.toLowerCase()}
        {value.length > 0 ? <span className="font-normal text-studio-subtle">· {value.length}{path === PROPERTY_TILES ? ` of ${MAX_PROPERTY_TILES}` : ""} now</span> : null}
      </button>
    </div>
  );
}

const iconButton =
  "grid h-8 w-8 place-items-center rounded-lg text-studio-muted transition-colors disabled:pointer-events-none disabled:opacity-30";
const iconButtonNeutral = `${iconButton} hover:bg-white hover:text-studio-ink`;

function RowControls({
  label,
  first,
  last,
  onUp,
  onDown,
  onRemove,
}: {
  label: string;
  first: boolean;
  last: boolean;
  onUp: () => void;
  onDown: () => void;
  onRemove: () => void;
}) {
  return (
    <div className="flex shrink-0 items-center gap-0.5">
      <button type="button" className={iconButtonNeutral} disabled={first} onClick={onUp} aria-label={`Move ${label} up`} title="Move up">
        <ArrowUp className="h-4 w-4" aria-hidden />
      </button>
      <button type="button" className={iconButtonNeutral} disabled={last} onClick={onDown} aria-label={`Move ${label} down`} title="Move down">
        <ArrowDown className="h-4 w-4" aria-hidden />
      </button>
      <button
        type="button"
        className={cn(iconButton, "hover:bg-studio-danger-soft hover:text-studio-danger")}
        onClick={onRemove}
        aria-label={`Remove ${label}`}
        title="Remove"
      >
        <Trash2 className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}

function nounFor(path: string) {
  const key = path.split(".").pop() || "";
  return LIST_NOUN[key] || "Item";
}

/** Prefer the live copy so editors can tell cards apart without opening each one. */
function itemHeading(item: unknown, path: string, index: number): string {
  const fallback = `${nounFor(path)} ${index + 1}`;
  if (typeof item === "string") {
    const trimmed = item.trim();
    return trimmed || fallback;
  }
  if (!item || typeof item !== "object") return fallback;
  const row = item as Record<string, unknown>;
  for (const key of ["text", "title", "label", "name", "heading"]) {
    const value = row[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return fallback;
}

/** Secondary line under the heading — link target or CTA label when heading used text. */
function itemPreview(item: unknown): string | null {
  if (!item || typeof item !== "object") return null;
  const row = item as Record<string, unknown>;
  const text = typeof row.text === "string" ? row.text.trim() : "";
  const label = typeof row.label === "string" ? row.label.trim() : "";
  const href = typeof row.href === "string" ? row.href.trim() : "";
  const bits: string[] = [];
  // Heading already shows text when present; surface the CTA / link under it.
  if (text && label) bits.push(label);
  else if (!text && label) bits.push(label);
  if (href) bits.push(href);
  return bits.length ? bits.join(" · ") : null;
}

function move(items: unknown[], index: number, direction: -1 | 1, onChange: (next: unknown[]) => void) {
  const next = items.slice();
  const target = index + direction;
  [next[index], next[target]] = [next[target], next[index]];
  onChange(next);
}

function blankLike(sample: unknown): unknown {
  if (typeof sample === "string") return "";
  if (Array.isArray(sample)) return [];
  if (sample && typeof sample === "object") {
    return Object.fromEntries(Object.entries(sample).map(([key, value]) => [key, blankLike(value)]));
  }
  if (typeof sample === "number") return 0;
  if (typeof sample === "boolean") return false;
  return "";
}
