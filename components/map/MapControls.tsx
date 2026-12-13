"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { MapLayersPanel } from "@/components/map/MapLayersControl";
import type { BasemapId, PinColorMode } from "@/lib/map/basemap";
import { cn } from "@/lib/utils/cn";
import { MAX_POLYGON_POINTS } from "@/lib/map/polygon";
import type { DrawMode } from "@/lib/map/useMapDrawing";

/**
 * Vertical map control stack: zoom, locate, draw, layers.
 */
export function MapControls({
  drawMode,
  hasShape,
  locating,
  basemap = "streets",
  pinMode = "status",
  shareUrl,
  bottomInset = 0,
  onZoomIn,
  onZoomOut,
  onLocate,
  onDraw,
  onClear,
  onBasemap,
  onPinMode,
  onLayersOpenChange,
}: {
  drawMode: DrawMode | null;
  hasShape: boolean;
  locating: boolean;
  basemap?: BasemapId;
  pinMode?: PinColorMode;
  shareUrl?: string;
  /** Pixels covered by the mobile results sheet — style panel must stay above it. */
  bottomInset?: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onLocate: () => void;
  onDraw: (mode: DrawMode) => void;
  onClear: () => void;
  onBasemap?: (next: BasemapId) => void;
  onPinMode?: (next: PinColorMode) => void;
  onLayersOpenChange?: (open: boolean) => void;
}) {
  const [layersOpen, setLayersOpen] = useState(false);
  /*
   * Where the style panel opens. It sits beside the last control, near the
   * bottom of short screens, so it flips upward when there is not room below
   * and is capped to the space it has (scrolling past that).
   */
  const [layersPlacement, setLayersPlacement] = useState<{
    up: boolean;
    maxHeight: number;
  }>({ up: false, maxHeight: 520 });
  const layersRef = useRef<HTMLDivElement>(null);

  const setOpen = (open: boolean) => {
    setLayersOpen(open);
    onLayersOpenChange?.(open);
  };

  const toggleLayers = () => {
    if (!layersOpen && layersRef.current) {
      const rect = layersRef.current.getBoundingClientRect();
      // Measure against the map's clipping box (it sits under the site
      // header), not the whole window — and keep clear of the results sheet.
      let bounds = { top: 0, bottom: window.innerHeight };
      for (let node = layersRef.current.parentElement; node; node = node.parentElement) {
        const { overflow, overflowY } = getComputedStyle(node);
        if (/(hidden|clip|auto|scroll)/.test(`${overflow} ${overflowY}`)) {
          const box = node.getBoundingClientRect();
          bounds = { top: Math.max(0, box.top), bottom: Math.min(window.innerHeight, box.bottom) };
          break;
        }
      }
      bounds.bottom = Math.max(bounds.top + 160, bounds.bottom - Math.max(0, bottomInset));
      const margin = 12;
      const below = bounds.bottom - rect.top - margin;
      const above = rect.bottom - bounds.top - margin;
      const wanted = 470;
      // Prefer opening upward on short mobile viewports with a bottom sheet.
      const up = bottomInset > 0 ? above >= 200 || above > below : below < wanted && above > below;
      setLayersPlacement({ up, maxHeight: Math.max(200, Math.floor(up ? above : below)) });
    }
    setOpen(!layersOpen);
  };
  const layersEnabled = Boolean(onBasemap && onPinMode);

  useEffect(() => {
    if (!layersOpen) return;
    const onDown = (event: MouseEvent) => {
      if (!layersRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [layersOpen]);

  return (
    <div className="relative flex flex-col items-end gap-2">
      <ControlButton label="Zoom in" onClick={onZoomIn}>
        <path d="M8 3.5v9M3.5 8h9" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5" />
      </ControlButton>
      <ControlButton label="Zoom out" onClick={onZoomOut}>
        <path d="M3.5 8h9" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5" />
      </ControlButton>
      <ControlButton
        label={locating ? "Finding your location…" : "Show my location"}
        active={locating}
        onClick={onLocate}
      >
        <circle cx="8" cy="8" r="3" stroke="currentColor" strokeWidth="1.5" />
        <path
          d="M8 1.5v2.5M8 12v2.5M1.5 8H4M12 8h2.5"
          stroke="currentColor"
          strokeLinecap="round"
          strokeWidth="1.5"
        />
      </ControlButton>

      <div className="mt-2 flex flex-col gap-2">
        <ControlButton
          label={drawMode === "polygon" ? "Cancel drawing" : "Draw an area"}
          active={drawMode === "polygon"}
          onClick={() => onDraw("polygon")}
        >
          <path
            d="M3 11.5 5 3.5l7 1.5 1 6.5-6.5 1.5L3 11.5Z"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle cx="3" cy="11.5" r="1.25" fill="currentColor" />
          <circle cx="5" cy="3.5" r="1.25" fill="currentColor" />
          <circle cx="12" cy="5" r="1.25" fill="currentColor" />
        </ControlButton>
        <ControlButton
          label={drawMode === "rectangle" ? "Cancel drawing" : "Draw a rectangle"}
          active={drawMode === "rectangle"}
          onClick={() => onDraw("rectangle")}
        >
          <rect
            x="2.5"
            y="3.5"
            width="11"
            height="9"
            rx="1"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeDasharray="2.5 2"
          />
        </ControlButton>
        {hasShape && (
          <ControlButton label="Clear drawn area" onClick={onClear}>
            <path
              d="M4 4l8 8M12 4l-8 8"
              stroke="currentColor"
              strokeLinecap="round"
              strokeWidth="1.5"
            />
          </ControlButton>
        )}
      </div>

      {layersEnabled && (
        <div ref={layersRef} className="relative mt-2">
          <ControlButton
            label="Map style and pin colors"
            active={layersOpen}
            onClick={toggleLayers}
          >
            <path
              d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11"
              stroke="currentColor"
              strokeLinecap="round"
              strokeWidth="1.5"
            />
            <circle cx="5.5" cy="4.5" r="1.4" fill="currentColor" />
            <circle cx="10" cy="8" r="1.4" fill="currentColor" />
            <circle cx="7" cy="11.5" r="1.4" fill="currentColor" />
          </ControlButton>
          {layersOpen && (
            <div
              role="dialog"
              aria-label="Map style"
              style={{ maxHeight: layersPlacement.maxHeight }}
              className={cn(
                "absolute right-full z-[1200] mr-2 overflow-y-auto overscroll-contain rounded-2xl border border-line bg-surface shadow-pop",
                layersPlacement.up ? "bottom-0" : "top-0",
              )}
            >
              <MapLayersPanel
                basemap={basemap}
                pinMode={pinMode}
                shareUrl={shareUrl}
                onBasemap={onBasemap!}
                onPinMode={onPinMode!}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ControlButton({
  label,
  active = false,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-pressed={active || undefined}
      className={cn(
        "flex h-10 w-10 items-center justify-center rounded-control shadow-pop transition-colors",
        active ? "bg-navy text-white" : "bg-surface text-ink hover:bg-surface-alt",
      )}
    >
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        {children}
      </svg>
    </button>
  );
}

/**
 * Instruction pill shown while drawing. Finish and Cancel are real buttons
 * because a phone has no double-click, right-click or Escape key.
 */
export function DrawHint({
  mode,
  pointCount,
  onFinish,
  onUndo,
  onCancel,
}: {
  mode: DrawMode;
  pointCount: number;
  onFinish: () => void;
  onUndo: () => void;
  onCancel: () => void;
}) {
  const message =
    mode === "rectangle"
      ? pointCount === 0
        ? "Tap one corner of the area"
        : "Now tap the opposite corner"
      : pointCount === 0
        ? "Tap the map to start your area"
        : pointCount < 3
          ? `Keep tapping to add points (${pointCount}/${MAX_POLYGON_POINTS})`
          : `Tap the first point or Finish to close (${pointCount}/${MAX_POLYGON_POINTS})`;

  return (
    <div
      role="status"
      className="absolute bottom-4 left-1/2 z-[400] flex w-max max-w-[calc(100%-2rem)] -translate-x-1/2 items-center gap-2 rounded-full bg-ink py-1.5 pl-4 pr-1.5 text-caption text-white shadow-pop"
    >
      <span>{message}</span>
      {pointCount > 0 && (
        <button
          type="button"
          onClick={onUndo}
          className="rounded-full px-3 py-1 font-medium text-white/80 transition-colors hover:bg-white/10 hover:text-white"
        >
          Undo
        </button>
      )}
      {mode === "polygon" && pointCount >= 3 && (
        <button
          type="button"
          onClick={onFinish}
          className="rounded-full bg-gold px-3 py-1 font-semibold text-ink transition-colors hover:bg-gold-deep"
        >
          Finish
        </button>
      )}
      <button
        type="button"
        onClick={onCancel}
        className="rounded-full px-3 py-1 font-medium text-white/80 transition-colors hover:bg-white/10 hover:text-white"
      >
        Cancel
      </button>
    </div>
  );
}
