"use client";

import { useId } from "react";
import { IncentiveGlyph } from "@/components/studio/editorial/incentiveIcons";
import {
  FIELD_HINTS,
  FIELD_LABELS,
  IMAGE_FIELDS,
  INCENTIVE_ICONS,
  type EditorialResource,
} from "@/components/studio/site/editorialConfig";
import { NumberBadge } from "@/components/studio/ui/Badge";
import { UploadZone } from "@/components/studio/ui/UploadZone";
import { Switch } from "@/components/ui/Switch";
import { cn } from "@/lib/utils/cn";

const inputClass =
  "h-10 w-full rounded-lg border border-studio-input bg-white px-3 text-small text-studio-ink outline-none transition-colors placeholder:text-studio-subtle hover:border-studio-subtle focus:border-studio-accent-dark disabled:cursor-not-allowed disabled:bg-studio-soft disabled:text-studio-subtle";

const LINK_FIELDS = new Set(["source_url", "website_url", "url", "image_url", "logo_url"]);
const VISIBILITY_FIELDS = new Set(["is_active", "is_hidden", "display_order"]);
const WIDE_FIELDS = new Set(["description", "source_url", "website_url", "url"]);

type Group = { key: string; title: string; description: string; fields: string[] };

function isToggle(field: string, values: Record<string, unknown>) {
  return typeof values[field] === "boolean" || field === "is_active" || field === "is_hidden";
}

function groupFields(fields: string[], values: Record<string, unknown>): Group[] {
  const content: string[] = [];
  const links: string[] = [];
  const visibility: string[] = [];
  for (const field of fields) {
    if (VISIBILITY_FIELDS.has(field) || isToggle(field, values)) visibility.push(field);
    else if (LINK_FIELDS.has(field)) links.push(field);
    else content.push(field);
  }
  return [
    { key: "content", title: "Content", description: "What visitors read on the homepage card.", fields: content },
    {
      key: "links",
      title: "Links & media",
      description: "Website URL (Visit website on the public card) and any images.",
      fields: links,
    },
    { key: "visibility", title: "Visibility & order", description: "Whether it shows, and where it sits in the list.", fields: visibility },
  ].filter((group) => group.fields.length > 0);
}

export function EditorialFields({
  resource,
  fields,
  values,
  disabled,
  uploading,
  onChange,
  onUpload,
  homepagePin,
}: {
  resource: EditorialResource | string;
  fields: string[];
  values: Record<string, unknown>;
  disabled?: boolean;
  uploading?: boolean;
  onChange: (field: string, value: unknown) => void;
  onUpload?: (field: string, file: File) => void;
  /** Partners / incentives: pin up to 3 cards on the homepage via Order 1–3. */
  homepagePin?: {
    pinned: boolean;
    pinnedCount: number;
    max: number;
    onToggle: (pinned: boolean) => void;
  };
}) {
  const baseId = useId();
  const groups = groupFields(fields, values);
  const pinFull = Boolean(homepagePin && !homepagePin.pinned && homepagePin.pinnedCount >= homepagePin.max);

  function renderField(field: string) {
    const label = FIELD_LABELS[field] || field;
    const hint = FIELD_HINTS[field];
    const id = `${baseId}-${field}`;

    if (isToggle(field, values)) {
      const on = Boolean(values[field]);
      return (
        <div
          key={field}
          className={cn(
            "col-span-full flex items-center justify-between gap-4 rounded-[10px] border px-3.5 py-3 transition-colors",
            on ? "border-studio-line bg-studio-soft" : "border-studio-line-soft bg-white",
          )}
        >
          <span className="min-w-0">
            <span id={`${id}-label`} className="block text-small font-semibold text-studio-ink">
              {label}
            </span>
            {hint ? <span className="mt-0.5 block text-caption text-studio-muted">{hint}</span> : null}
          </span>
          <Switch
            aria-labelledby={`${id}-label`}
            checked={on}
            disabled={disabled}
            onCheckedChange={(checked) => onChange(field, checked)}
          />
        </div>
      );
    }

    if (field === "icon" && resource === "incentives") {
      const current = values[field] == null ? "home" : String(values[field]);
      return (
        <div key={field} className="col-span-full">
          <p id={`${id}-label`} className="mb-1.5 text-caption font-semibold text-studio-ink">
            {label}
          </p>
          <div role="radiogroup" aria-labelledby={`${id}-label`} className="grid grid-cols-3 gap-2 min-[520px]:grid-cols-6">
            {INCENTIVE_ICONS.map((icon) => {
              const active = current === icon.value;
              return (
                <button
                  key={icon.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={disabled}
                  onClick={() => onChange(field, icon.value)}
                  className={cn(
                    "flex flex-col items-center gap-1.5 rounded-[10px] border px-2 py-2.5 text-caption font-semibold transition-colors disabled:opacity-60",
                    active
                      ? "border-studio-ink bg-studio-accent-soft text-studio-ink"
                      : "border-studio-line bg-white text-studio-ink-soft hover:bg-studio-hover",
                  )}
                >
                  <span
                    className={cn(
                      "grid h-8 w-8 place-items-center rounded-lg",
                      active ? "bg-studio-ink text-white" : "bg-studio-chip text-studio-ink-soft",
                    )}
                    aria-hidden
                  >
                    <IncentiveGlyph value={icon.value} className="h-4 w-4" />
                  </span>
                  {icon.label}
                </button>
              );
            })}
          </div>
          {hint ? <p className="mt-1 text-caption text-studio-muted">{hint}</p> : null}
        </div>
      );
    }

    if (IMAGE_FIELDS.has(field)) {
      const url = values[field] == null ? "" : String(values[field]);
      const logo = field === "logo_url";
      return (
        <div key={field} className="col-span-full">
          <label htmlFor={id} className="mb-1.5 block text-caption font-semibold text-studio-ink">
            {label}
          </label>
          <div className="grid gap-3 min-[600px]:grid-cols-[minmax(0,1fr)_11rem]">
            <div className="min-w-0 space-y-2">
              <input
                id={id}
                className={inputClass}
                value={url}
                placeholder="https://…"
                disabled={disabled}
                onChange={(event) => onChange(field, event.target.value)}
              />
              {onUpload ? (
                <UploadZone
                  compact
                  multiple={false}
                  accept="image/jpeg,image/png,image/webp"
                  title={url ? "Replace image" : "Drop an image here"}
                  description="JPEG, PNG or WebP · up to 8 MB"
                  buttonLabel="Choose image"
                  busy={uploading}
                  onFiles={(files) => {
                    const file = files[0];
                    if (file && !disabled) onUpload(field, file);
                  }}
                />
              ) : null}
              {hint ? <p className="text-caption text-studio-muted">{hint}</p> : null}
            </div>
            <div
              className={cn(
                "grid aspect-[16/10] place-items-center overflow-hidden rounded-[10px] border border-studio-line bg-studio-soft",
                Boolean(uploading) && "animate-pulse",
              )}
            >
              {url ? (
                // eslint-disable-next-line @next/next/no-img-element -- admin preview of arbitrary CMS URLs
                <img src={url} alt="" className={cn("h-full w-full", logo ? "object-contain p-3" : "object-cover")} />
              ) : (
                <span className="px-3 text-center text-caption text-studio-subtle">
                  {uploading ? "Uploading…" : "No image yet"}
                </span>
              )}
            </div>
          </div>
        </div>
      );
    }

    const isLink =
      field === "source_url" || field === "website_url" || field === "url";
    const linkValue = values[field] == null ? "" : String(values[field]).trim();
    const linkHref =
      isLink && linkValue
        ? /^https?:\/\//i.test(linkValue)
          ? linkValue
          : `https://${linkValue}`
        : "";

    if (isLink) {
      return (
        <div key={field} className="col-span-full min-w-0">
          <label htmlFor={id} className="mb-1.5 block text-caption font-semibold text-studio-ink">
            {label}
          </label>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              id={id}
              type="url"
              inputMode="url"
              autoComplete="url"
              className={cn(inputClass, "min-w-0 flex-1")}
              value={values[field] == null ? "" : String(values[field])}
              placeholder="https://…"
              disabled={disabled}
              onChange={(event) => onChange(field, event.target.value)}
            />
            {linkHref ? (
              <a
                href={linkHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 shrink-0 items-center justify-center rounded-lg border border-studio-line bg-white px-3 text-caption font-semibold text-studio-ink hover:bg-studio-hover"
              >
                Open link
              </a>
            ) : null}
          </div>
          {hint ? <p className="mt-1 text-caption text-studio-muted">{hint}</p> : null}
        </div>
      );
    }

    return (
      <div key={field} className={cn("min-w-0", WIDE_FIELDS.has(field) && "col-span-full")}>
        <label htmlFor={id} className="mb-1.5 block text-caption font-semibold text-studio-ink">
          {label}
        </label>
        <input
          id={id}
          className={inputClass}
          value={values[field] == null ? "" : String(values[field])}
          disabled={disabled}
          inputMode={field === "display_order" ? "numeric" : undefined}
          onChange={(event) => onChange(field, event.target.value)}
        />
        {hint ? <p className="mt-1 text-caption text-studio-muted">{hint}</p> : null}
      </div>
    );
  }

  return (
    <div className="divide-y divide-studio-line-soft">
      {homepagePin ? (
        <section className="pb-4">
          <div
            className={cn(
              "flex items-center justify-between gap-4 rounded-[10px] border px-3.5 py-3 transition-colors",
              homepagePin.pinned ? "border-studio-line bg-studio-soft" : "border-studio-line-soft bg-white",
            )}
          >
            <span className="min-w-0">
              <span id={`${baseId}-homepage-pin-label`} className="block text-small font-semibold text-studio-ink">
                Pin to homepage
              </span>
              <span className="mt-0.5 block text-caption text-studio-muted">
                {homepagePin.pinned
                  ? `Showing on the homepage (${homepagePin.pinnedCount} of ${homepagePin.max}).`
                  : pinFull
                    ? `Homepage is full (${homepagePin.max} pinned). Unpin another card first.`
                    : `Up to ${homepagePin.max} cards. Currently ${homepagePin.pinnedCount} pinned.`}
              </span>
            </span>
            <Switch
              aria-labelledby={`${baseId}-homepage-pin-label`}
              checked={homepagePin.pinned}
              disabled={disabled || pinFull}
              onCheckedChange={(checked) => homepagePin.onToggle(checked)}
            />
          </div>
        </section>
      ) : null}
      {groups.map((group, index) => (
        <section key={group.key} aria-labelledby={`${baseId}-${group.key}`} className="py-4 first:pt-0 last:pb-0">
          <div className="mb-3 flex items-start gap-2.5">
            <NumberBadge value={index + 1} className="mt-px" />
            <div className="min-w-0">
              <h3 id={`${baseId}-${group.key}`} className="text-small font-semibold text-studio-ink">
                {group.title}
              </h3>
              <p className="text-caption text-studio-muted">{group.description}</p>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">{group.fields.map(renderField)}</div>
        </section>
      ))}
    </div>
  );
}
