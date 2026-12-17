"use client";

import { useState } from "react";
import {
  MAP_BASEMAPS,
  PIN_COLOR_MODE_LABELS,
  type BasemapId,
  type PinColorMode,
} from "@/lib/map/basemap";
import { pinModeLegend } from "@/lib/map/pinStyles";
import { SCHOOL_LEVEL_COLORS, SCHOOL_NO_CATCHMENT_COLOR } from "@/lib/map/schoolStyles";
import { cn } from "@/lib/utils/cn";

/** Small painted previews so the basemap choice is visual, not just a word. */
const BASEMAP_SWATCH: Record<string, string> = {
  streets:
    "linear-gradient(135deg, #eef1ea 0%, #eef1ea 38%, #f7d9a8 38%, #f7d9a8 46%, #e6ecdf 46%, #e6ecdf 70%, #aad3df 70%)",
  satellite:
    "linear-gradient(135deg, #3c4a2f 0%, #56643f 35%, #6f6a52 55%, #2f4a5a 75%, #24394a 100%)",
};

const PIN_MODE_HINT: Record<PinColorMode, string> = {
  status: "Colour tags by for sale or sold.",
  price: "Colour tags by price band.",
  dom: "Colour tags by how long they've been listed.",
};

function SectionLabel({ children }: { children: string }) {
  return (
    <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-subtle">
      {children}
    </p>
  );
}

/**
 * Map style panel, opened from the layers control: basemap, pin colouring
 * (with its legend) and a share link.
 */
export function MapLayersPanel({
  basemap,
  pinMode,
  shareUrl,
  onBasemap,
  onPinMode,
  showSchools = false,
  onShowSchools,
}: {
  basemap: BasemapId;
  pinMode: PinColorMode;
  shareUrl?: string;
  onBasemap: (next: BasemapId) => void;
  onPinMode: (next: PinColorMode) => void;
  showSchools?: boolean;
  onShowSchools?: (next: boolean) => void;
}) {
  const legend = pinModeLegend(pinMode);
  const [copied, setCopied] = useState(false);

  const copyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked: nothing useful to show.
    }
  };

  return (
    <div className="w-[min(18rem,calc(100vw-5rem))] p-3.5">
      <SectionLabel>Map style</SectionLabel>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Basemap">
        {(Object.keys(MAP_BASEMAPS) as BasemapId[]).map((id) => {
          const selected = basemap === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={selected}
              onClick={() => onBasemap(id)}
              className={cn(
                "group rounded-xl border p-1.5 text-left transition-all",
                selected
                  ? "border-navy bg-navy-tint ring-1 ring-navy"
                  : "border-line hover:border-ink-subtle",
              )}
            >
              <span
                aria-hidden
                className="block h-10 w-full rounded-lg"
                style={{ background: BASEMAP_SWATCH[id] ?? "var(--color-surface-alt)" }}
              />
              <span
                className={cn(
                  "mt-1.5 flex items-center justify-between px-1 text-caption font-semibold",
                  selected ? "text-navy" : "text-ink-soft",
                )}
              >
                {MAP_BASEMAPS[id].label}
                {selected && <CheckIcon />}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-4">
        <SectionLabel>Colour tags by</SectionLabel>
        <div
          className="grid grid-cols-3 gap-1 rounded-xl bg-surface-alt p-1"
          role="group"
          aria-label="Pin colors"
        >
          {(Object.keys(PIN_COLOR_MODE_LABELS) as PinColorMode[]).map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={pinMode === id}
              onClick={() => onPinMode(id)}
              className={cn(
                "rounded-lg px-2 py-1.5 text-caption font-semibold transition-all",
                pinMode === id
                  ? "bg-surface text-navy shadow-card"
                  : "text-ink-muted hover:text-ink",
              )}
            >
              {id === "dom" ? "Days listed" : PIN_COLOR_MODE_LABELS[id]}
            </button>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-ink-muted">{PIN_MODE_HINT[pinMode]}</p>

        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Pin legend">
          {legend.map((item) => (
            <li
              key={item.label}
              className="inline-flex items-center gap-1.5 rounded-full border border-line-soft bg-surface-alt px-2 py-0.5 text-[11px] font-medium text-ink-soft"
            >
              <span
                className="inline-block h-2.5 w-2.5 rounded-full ring-2 ring-white"
                style={{ background: item.color }}
                aria-hidden
              />
              {item.label}
            </li>
          ))}
        </ul>
      </div>

      {onShowSchools && (
        <div className="mt-4">
          <SectionLabel>Overlays</SectionLabel>
          <button
            type="button"
            role="switch"
            aria-checked={showSchools}
            onClick={() => onShowSchools(!showSchools)}
            className={cn(
              "flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-caption font-semibold transition-colors",
              showSchools ? "border-navy bg-navy-tint text-navy" : "border-line text-ink hover:border-ink-subtle",
            )}
          >
            Schools &amp; catchments
            <span
              aria-hidden
              className={cn(
                "relative inline-block h-4 w-7 rounded-full transition-colors",
                showSchools ? "bg-navy" : "bg-line",
              )}
            >
              <span
                className={cn(
                  "absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all",
                  showSchools ? "left-3.5" : "left-0.5",
                )}
              />
            </span>
          </button>
          {showSchools && (
            <>
              <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="School legend">
                {[
                  { label: "Elementary", color: SCHOOL_LEVEL_COLORS.elementary },
                  { label: "Secondary", color: SCHOOL_LEVEL_COLORS.secondary },
                  { label: "No official catchment", color: SCHOOL_NO_CATCHMENT_COLOR },
                ].map((item) => (
                  <li
                    key={item.label}
                    className="inline-flex items-center gap-1.5 rounded-full border border-line-soft bg-surface-alt px-2 py-0.5 text-[11px] font-medium text-ink-soft"
                  >
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-full ring-2 ring-white"
                      style={{ background: item.color }}
                      aria-hidden
                    />
                    {item.label}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[11px] text-ink-muted">
                Shaded areas are official board catchments. Where a board publishes none, no
                area is drawn. Zoom in to see schools.
              </p>
            </>
          )}
        </div>
      )}

      {shareUrl && (
        <button
          type="button"
          onClick={() => void copyLink()}
          className={cn(
            "mt-4 flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-2 text-caption font-semibold transition-colors",
            copied
              ? "border-navy bg-navy text-white"
              : "border-line text-ink hover:border-navy hover:text-navy",
          )}
        >
          {copied ? <CheckIcon /> : <LinkIcon />}
          {copied ? "Link copied" : "Copy map link"}
        </button>
      )}
    </div>
  );
}

function CheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="m3.5 8.5 3 3 6-7"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function LinkIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M6.5 9.5a3 3 0 0 0 4.24 0l2.12-2.12a3 3 0 0 0-4.24-4.24L7.9 3.85M9.5 6.5a3 3 0 0 0-4.24 0L3.14 8.62a3 3 0 0 0 4.24 4.24l.71-.71"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
