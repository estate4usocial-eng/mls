"use client";

import { Loader2, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent, type WheelEvent } from "react";
import { StudioButton } from "@/components/studio/StudioButton";
import { Modal } from "@/components/ui/Modal";
import { cropImage, loadForCrop } from "@/lib/studio/imageTools";
import { cn } from "@/lib/utils/cn";

const ASPECTS = [
  { id: "original", label: "Original", ratio: null },
  { id: "16:9", label: "16:9", ratio: 16 / 9 },
  { id: "4:3", label: "4:3", ratio: 4 / 3 },
  { id: "3:2", label: "3:2", ratio: 3 / 2 },
  { id: "1:1", label: "Square", ratio: 1 },
] as const;

const MAX_ZOOM = 4;
const MAX_VIEW_HEIGHT = 420;

/**
 * Crop a photo: pick an aspect ratio, drag to position, zoom with the slider
 * or the mouse wheel. Hands back a new File; the caller uploads it.
 */
export function CropDialog({
  open,
  src,
  name,
  onClose,
  onApply,
}: {
  open: boolean;
  src: string | null;
  name: string;
  onClose: () => void;
  onApply: (file: File) => Promise<void> | void;
}) {
  return (
    <Modal open={open} onClose={onClose} title="Crop photo" description="Drag to position. Zoom with the slider or your mouse wheel." size="lg">
      {open && src ? <CropBody key={src} src={src} name={name} onClose={onClose} onApply={onApply} /> : null}
    </Modal>
  );
}

function CropBody({
  src,
  name,
  onClose,
  onApply,
}: {
  src: string;
  name: string;
  onClose: () => void;
  onApply: (file: File) => Promise<void> | void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [img, setImg] = useState<{ w: number; h: number } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [aspect, setAspect] = useState<(typeof ASPECTS)[number]["id"]>("16:9");
  const [zoom, setZoom] = useState(1);
  /** Centre of the crop in source pixels. */
  const [center, setCenter] = useState<{ x: number; y: number } | null>(null);
  const [wrapWidth, setWrapWidth] = useState(640);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dragFrom = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null);

  useEffect(() => {
    let alive = true;
    loadForCrop(src)
      .then((el) => {
        if (!alive) return;
        setImg({ w: el.naturalWidth, h: el.naturalHeight });
        setCenter({ x: el.naturalWidth / 2, y: el.naturalHeight / 2 });
      })
      .catch(() => alive && setLoadError("This image's host doesn't allow editing here. Download it, crop it, and upload it again."));
    return () => {
      alive = false;
    };
  }, [src]);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWrapWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  if (loadError) {
    return (
      <div className="space-y-4">
        <p className="rounded-lg border border-studio-danger-line bg-studio-danger-soft px-3 py-2.5 text-small text-studio-ink">{loadError}</p>
        <div className="flex justify-end">
          <StudioButton variant="secondary" onClick={onClose}>
            Close
          </StudioButton>
        </div>
      </div>
    );
  }

  const ratio = ASPECTS.find((a) => a.id === aspect)?.ratio ?? (img ? img.w / img.h : 16 / 9);
  // Viewport (CSS px) at the chosen ratio, fitted to the dialog.
  let viewW = Math.max(200, wrapWidth);
  let viewH = viewW / ratio;
  if (viewH > MAX_VIEW_HEIGHT) {
    viewH = MAX_VIEW_HEIGHT;
    viewW = viewH * ratio;
  }

  const geometry = img && center ? layout(img, center, zoom, viewW, viewH) : null;

  function clampCenter(next: { x: number; y: number }, z = zoom) {
    if (!img) return next;
    const s = Math.max(viewW / img.w, viewH / img.h) * z;
    const halfW = viewW / (2 * s);
    const halfH = viewH / (2 * s);
    return {
      x: Math.min(img.w - halfW, Math.max(halfW, next.x)),
      y: Math.min(img.h - halfH, Math.max(halfH, next.y)),
    };
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!center) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragFrom.current = { x: event.clientX, y: event.clientY, cx: center.x, cy: center.y };
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!dragFrom.current || !geometry) return;
    const { x, y, cx, cy } = dragFrom.current;
    setCenter(clampCenter({ x: cx - (event.clientX - x) / geometry.scale, y: cy - (event.clientY - y) / geometry.scale }));
  }

  function setZoomClamped(value: number) {
    const z = Math.min(MAX_ZOOM, Math.max(1, value));
    setZoom(z);
    if (center) setCenter(clampCenter(center, z));
  }

  function onWheel(event: WheelEvent<HTMLDivElement>) {
    setZoomClamped(zoom * (event.deltaY < 0 ? 1.08 : 1 / 1.08));
  }

  async function apply() {
    if (!geometry) return;
    setSaving(true);
    setError(null);
    try {
      const file = await cropImage(src, geometry.area, name || "photo.jpg");
      await onApply(file);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not crop that image.");
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Aspect ratio">
        {ASPECTS.map((option) => (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={aspect === option.id}
            onClick={() => {
              setAspect(option.id);
            }}
            className={cn(
              "h-8 rounded-full border px-3 text-caption font-semibold transition-colors",
              aspect === option.id ? "border-studio-ink bg-studio-ink text-white" : "border-studio-line bg-white text-studio-ink-soft hover:bg-studio-hover",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div ref={wrap} className="w-full">
        <div
          className="relative mx-auto touch-none select-none overflow-hidden rounded-lg bg-[#1b1b1b] cursor-move"
          style={{ width: viewW, height: viewH }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={() => (dragFrom.current = null)}
          onPointerCancel={() => (dragFrom.current = null)}
          onWheel={onWheel}
        >
          {geometry ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={src}
              alt=""
              draggable={false}
              crossOrigin={src.startsWith("blob:") ? undefined : "anonymous"}
              className="pointer-events-none absolute left-0 top-0 max-w-none origin-top-left"
              style={{
                width: img!.w * geometry.scale,
                height: img!.h * geometry.scale,
                transform: `translate(${geometry.offsetX}px, ${geometry.offsetY}px)`,
              }}
            />
          ) : (
            <span className="absolute inset-0 grid place-items-center text-white/70">
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
            </span>
          )}
          {/* Rule-of-thirds guides */}
          <span className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3" aria-hidden>
            {Array.from({ length: 9 }).map((_, i) => (
              <span key={i} className="border border-white/15" />
            ))}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <ZoomOut className="h-4 w-4 shrink-0 text-studio-muted" aria-hidden />
        <input
          type="range"
          min={1}
          max={MAX_ZOOM}
          step={0.01}
          value={zoom}
          onChange={(e) => setZoomClamped(Number(e.target.value))}
          aria-label="Zoom"
          className="min-w-0 flex-1 accent-studio-ink"
        />
        <ZoomIn className="h-4 w-4 shrink-0 text-studio-muted" aria-hidden />
        {geometry ? (
          <span className="shrink-0 text-caption tabular-nums text-studio-muted">
            {Math.round(geometry.area.width)}×{Math.round(geometry.area.height)}px
          </span>
        ) : null}
      </div>

      {error ? (
        <p className="rounded-lg border border-studio-danger-line bg-studio-danger-soft px-3 py-2 text-caption text-studio-ink">{error}</p>
      ) : null}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <StudioButton variant="secondary" size="md" onClick={onClose} disabled={saving}>
          Cancel
        </StudioButton>
        <StudioButton size="md" onClick={() => void apply()} loading={saving} disabled={!geometry}>
          Apply crop
        </StudioButton>
      </div>
    </div>
  );
}

/** Where the image sits in the viewport, and which source rectangle is visible. */
function layout(img: { w: number; h: number }, center: { x: number; y: number }, zoom: number, viewW: number, viewH: number) {
  const scale = Math.max(viewW / img.w, viewH / img.h) * zoom;
  const width = viewW / scale;
  const height = viewH / scale;
  const x = Math.min(img.w - width, Math.max(0, center.x - width / 2));
  const y = Math.min(img.h - height, Math.max(0, center.y - height / 2));
  return { scale, offsetX: -x * scale, offsetY: -y * scale, area: { x, y, width, height } };
}
