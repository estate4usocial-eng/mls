"use client";

import { Crop, FileText, GripVertical, Loader2, Trash2 } from "lucide-react";
import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import type { StudioPreconAttachment } from "@/lib/api/studioAdmin";
import { cn } from "@/lib/utils/cn";

export const isImageAttachment = (a: StudioPreconAttachment) =>
  a.mimeType.startsWith("image/") || /\.(jpe?g|png|webp|gif|avif)(\?|$)/i.test(a.url);

/**
 * Photo grid reordered by dragging (mouse, pen, or touch — pointer events, so
 * it works on phones) or from the keyboard: focus a card's handle and use the
 * arrow keys, Home, or End. The first image is the cover.
 */
export function SortablePhotoGrid({
  items,
  onMove,
  onCaption,
  onRemove,
  onCrop,
  busyIndex,
}: {
  items: StudioPreconAttachment[];
  onMove: (from: number, to: number) => void;
  onCaption: (index: number, title: string) => void;
  onRemove: (index: number) => void;
  onCrop: (index: number) => void;
  /** Card currently being replaced (e.g. a crop uploading). */
  busyIndex?: number | null;
}) {
  const [drag, setDrag] = useState<{ from: number; over: number } | null>(null);
  const [announce, setAnnounce] = useState("");
  const scrollTimer = useRef<number | null>(null);

  function indexAt(x: number, y: number): number | null {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-photo-index]");
    return el ? Number(el.dataset.photoIndex) : null;
  }

  /** Nudge the Studio's scrolling column when dragging near its edges. */
  function autoScroll(y: number) {
    const main = document.getElementById("main");
    if (!main) return;
    const rect = main.getBoundingClientRect();
    const edge = 72;
    const speed = y < rect.top + edge ? -14 : y > rect.bottom - edge ? 14 : 0;
    if (scrollTimer.current) window.cancelAnimationFrame(scrollTimer.current);
    if (speed) {
      const step = () => {
        main.scrollBy({ top: speed });
        scrollTimer.current = window.requestAnimationFrame(step);
      };
      scrollTimer.current = window.requestAnimationFrame(step);
    }
  }

  function stopScroll() {
    if (scrollTimer.current) window.cancelAnimationFrame(scrollTimer.current);
    scrollTimer.current = null;
  }

  function onPointerDown(event: PointerEvent<HTMLElement>, index: number) {
    if (event.button !== 0 || items.length < 2) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({ from: index, over: index });
  }

  function onPointerMove(event: PointerEvent<HTMLElement>) {
    if (!drag) return;
    const over = indexAt(event.clientX, event.clientY);
    if (over != null && over !== drag.over) setDrag({ ...drag, over });
    autoScroll(event.clientY);
  }

  function finish(commit: boolean) {
    stopScroll();
    if (drag && commit && drag.over !== drag.from) {
      onMove(drag.from, drag.over);
      setAnnounce(`Moved to position ${drag.over + 1} of ${items.length}.`);
    }
    setDrag(null);
  }

  function onHandleKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = items.length - 1;
    const target =
      event.key === "ArrowLeft" || event.key === "ArrowUp"
        ? index - 1
        : event.key === "ArrowRight" || event.key === "ArrowDown"
          ? index + 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : null;
    if (target == null) return;
    event.preventDefault();
    const to = Math.max(0, Math.min(last, target));
    if (to === index) return;
    onMove(index, to);
    setAnnounce(`Moved to position ${to + 1} of ${items.length}.`);
    // Keep focus on the moved card's handle after re-render.
    window.requestAnimationFrame(() =>
      document.querySelector<HTMLButtonElement>(`[data-photo-handle="${to}"]`)?.focus(),
    );
  }

  return (
    <>
      <p className="sr-only" aria-live="assertive">
        {announce}
      </p>
      <ul className="grid grid-cols-1 gap-3 min-[600px]:grid-cols-2 min-[1200px]:grid-cols-3">
        {items.map((attachment, index) => {
          const image = isImageAttachment(attachment);
          const dragging = drag?.from === index;
          const target = drag && drag.over === index && drag.from !== index;
          const busy = busyIndex === index;
          return (
            <li
              key={`${attachment.url}-${index}`}
              data-photo-index={index}
              className={cn(
                "overflow-hidden rounded-[10px] border bg-white transition-[opacity,box-shadow,border-color] duration-150",
                dragging ? "border-studio-accent opacity-40" : "border-studio-line",
                target && "border-studio-accent-dark shadow-[0_0_0_3px_#c9a96a55]",
              )}
            >
              <div
                className={cn(
                  "relative aspect-[16/10] touch-none select-none bg-studio-soft",
                  items.length > 1 && (drag ? "cursor-grabbing" : "cursor-grab"),
                )}
                onPointerDown={(e) => onPointerDown(e, index)}
                onPointerMove={onPointerMove}
                onPointerUp={() => finish(true)}
                onPointerCancel={() => finish(false)}
              >
                {image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={attachment.url}
                    alt={attachment.title || `Photo ${index + 1}`}
                    draggable={false}
                    className="pointer-events-none h-full w-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <span className="grid h-full w-full place-items-center text-studio-muted">
                    <FileText className="h-7 w-7" aria-hidden />
                  </span>
                )}
                <span className="pointer-events-none absolute left-2 top-2 flex gap-1.5">
                  <span className="rounded-md bg-black/60 px-1.5 py-0.5 text-[0.6875rem] font-semibold tabular-nums text-white">
                    {index + 1}
                  </span>
                  {index === 0 && image ? (
                    <span className="rounded-md bg-studio-accent px-1.5 py-0.5 text-[0.6875rem] font-semibold text-[#1b1b1b]">Cover</span>
                  ) : null}
                </span>
                {items.length > 1 ? (
                  <button
                    type="button"
                    data-photo-handle={index}
                    aria-label={`Reorder ${attachment.title || `photo ${index + 1}`}, position ${index + 1} of ${items.length}. Drag, or use the arrow keys.`}
                    title="Drag to reorder (or focus and use arrow keys)"
                    onKeyDown={(e) => onHandleKey(e, index)}
                    className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-md bg-white/90 text-studio-ink shadow-sm backdrop-blur"
                  >
                    <GripVertical className="h-4 w-4" aria-hidden />
                  </button>
                ) : null}
                {busy ? (
                  <span className="absolute inset-0 grid place-items-center bg-white/70 text-caption font-semibold text-studio-ink">
                    <span className="flex items-center gap-1.5">
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Saving crop…
                    </span>
                  </span>
                ) : null}
              </div>
              <div className="flex items-center gap-1.5 p-2">
                <input
                  aria-label={`Caption for file ${index + 1}`}
                  value={attachment.title}
                  placeholder="Label / caption"
                  onChange={(e) => onCaption(index, e.target.value)}
                  className="h-9 min-w-0 flex-1 rounded-lg border border-studio-input bg-white px-2.5 text-caption text-studio-ink"
                />
                {image ? (
                  <CardAction label={`Crop ${attachment.title || `photo ${index + 1}`}`} onClick={() => onCrop(index)} disabled={busy}>
                    <Crop className="h-3.5 w-3.5" />
                  </CardAction>
                ) : null}
                <CardAction label={`Remove file ${index + 1}`} onClick={() => onRemove(index)} disabled={busy} danger>
                  <Trash2 className="h-3.5 w-3.5" />
                </CardAction>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function CardAction({
  label,
  onClick,
  disabled,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-studio-line text-studio-muted transition-colors disabled:pointer-events-none disabled:opacity-35",
        danger ? "hover:border-studio-danger-line hover:bg-studio-danger-soft hover:text-studio-danger" : "hover:bg-studio-hover hover:text-studio-ink",
      )}
    >
      {children}
    </button>
  );
}
