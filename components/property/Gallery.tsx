"use client";

import { createPortal } from "react-dom";
import { SafeImage } from "@/components/ui/SafeImage";
import { useCallback, useEffect, useMemo, useRef, useState, type TouchEvent } from "react";
import { cn } from "@/lib/utils/cn";
import { useScrollLock } from "@/lib/hooks/useScrollLock";
import type { PropertyImage } from "@/lib/types/domain";

/**
 * Photo gallery with a lightbox.
 *
 * Keyboard: arrows move between photos, Escape closes the lightbox.
 * Lightbox swaps use a keyed <img> (not next/image) so the counter and the
 * visible photo stay in sync — next/image was keeping the previous frame
 * painted while the index advanced.
 */
export function Gallery({
  images,
  address,
}: {
  images: PropertyImage[];
  address: string;
}) {
  const [rawIndex, setIndex] = useState(0);
  const [lightboxRequested, setLightbox] = useState(false);
  // URLs that failed to load — drop them so we never keep blank tiles in the set.
  const [failedUrls, setFailedUrls] = useState<Set<string>>(() => new Set());

  const photos = useMemo(
    () => images.filter((image) => image.url && !failedUrls.has(image.url)),
    [images, failedUrls],
  );
  const count = photos.length;
  // Derived, not synced in an effect: when a photo fails and drops out, the
  // index stays inside the surviving set and the lightbox closes if none remain.
  const index = count === 0 ? 0 : Math.min(rawIndex, count - 1);
  const lightbox = lightboxRequested && count > 0;
  useScrollLock(lightbox);
  // Natural size of the last photo shown, so the arrows sit on its edges. Kept
  // while the next one loads, so they do not jump.
  const [photoSize, setPhotoSize] = useState<{ width: number; height: number } | null>(null);

  const markFailed = useCallback((url: string) => {
    setFailedUrls((prev) => {
      if (prev.has(url)) return prev;
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  }, []);

  const go = useCallback(
    (delta: number) => {
      if (count <= 1) return;
      setIndex((current) => (Math.min(current, count - 1) + delta + count) % count);
    },
    [count],
  );

  const touchStartX = useRef<number | null>(null);

  const onTouchStart = useCallback((event: TouchEvent) => {
    touchStartX.current = event.changedTouches[0]?.clientX ?? null;
  }, []);

  const onTouchEnd = useCallback(
    (event: TouchEvent) => {
      const start = touchStartX.current;
      touchStartX.current = null;
      if (start === null) return;
      const end = event.changedTouches[0]?.clientX;
      if (end === undefined) return;
      const delta = end - start;
      if (Math.abs(delta) < 48) return;
      go(delta < 0 ? 1 : -1);
    },
    [go],
  );

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLightbox(false);
      if (event.key === "ArrowRight") {
        event.preventDefault();
        go(1);
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        go(-1);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [lightbox, go]);

  // Warm the neighbours so next/prev paints immediately.
  useEffect(() => {
    if (!lightbox || count <= 1) return;
    for (const offset of [-2, -1, 1, 2]) {
      const target = photos[(index + offset + count) % count]?.url;
      if (!target || typeof window === "undefined") continue;
      const preload = new window.Image();
      preload.decoding = "async";
      preload.src = target;
    }
  }, [lightbox, index, count, photos]);

  // No usable photos — skip the gallery entirely (no blank tiles / placeholders).
  if (count === 0) return null;

  const current = photos[index] ?? photos[0];

  const open = (photoIndex: number) => {
    setIndex(photoIndex);
    setLightbox(true);
  };
  // Supporting tiles beside the hero: up to four, laid out by how many exist.
  const thumbs = photos.slice(1, 5);
  const remaining = count - 1 - thumbs.length;

  return (
    <>
      <div
        className={cn(
          "grid gap-2 sm:h-[360px] lg:h-[440px]",
          // 1: hero alone. 2: two equal halves. 3+: hero with a side block.
          count === 2 ? "sm:grid-cols-2" : count >= 3 ? "sm:grid-cols-[2fr_1fr]" : "",
          count === 1 && "sm:h-[420px] lg:h-[520px]",
        )}
      >
        <button
          type="button"
          onClick={() => open(0)}
          className="group relative h-[240px] overflow-hidden rounded-surface bg-surface-alt sm:h-full"
          aria-label={`View photo 1 of ${count} full screen`}
        >
          <SafeImage
            src={photos[0].url}
            alt={`${address} — main photo`}
            fill
            priority
            sizes={
              count === 1
                ? "(max-width: 1280px) 100vw, 1280px"
                : count === 2
                  ? "(max-width: 640px) 100vw, 50vw"
                  : "(max-width: 640px) 100vw, (max-width: 1280px) 70vw, 900px"
            }
            className="object-cover transition-transform duration-500 group-hover:scale-[1.02]"
            onError={() => markFailed(photos[0].url)}
          />
          <PhotoCount count={count} />
        </button>

        {thumbs.length > 0 && (
          <div
            className={cn(
              "hidden h-full min-h-0 gap-2 sm:grid",
              thumbs.length === 1 && "grid-cols-1 grid-rows-1",
              thumbs.length === 2 && "grid-cols-1 grid-rows-2",
              // Four photos: one tall tile beside two stacked, so no cell sits empty.
              thumbs.length === 3 && "grid-cols-2 grid-rows-2 [&>*:first-child]:row-span-2",
              thumbs.length === 4 && "grid-cols-2 grid-rows-2",
            )}
          >
            {thumbs.map((image, i) => {
              const photoIndex = i + 1;
              const isLast = i === thumbs.length - 1;
              const more = isLast && remaining > 0;
              return (
                <button
                  key={`${photoIndex}-${image.url}`}
                  type="button"
                  onClick={() => open(photoIndex)}
                  className="group relative min-h-0 overflow-hidden rounded-surface bg-surface-alt"
                  aria-label={
                    more
                      ? `View all ${count} photos full screen`
                      : `View photo ${photoIndex + 1} of ${count} full screen`
                  }
                >
                  <SafeImage
                    src={image.url}
                    alt={`${address} — photo ${photoIndex + 1}`}
                    fill
                    sizes={count === 2 ? "(max-width: 640px) 100vw, 50vw" : "(max-width: 1280px) 30vw, 420px"}
                    className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    onError={() => markFailed(image.url)}
                  />
                  {more && (
                    <span className="absolute inset-0 flex items-center justify-center bg-ink/55 text-small font-semibold text-white">
                      +{remaining} more
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Portal to body so z-index beats the sticky navbar (z-520+), same as Modal. */}
      {lightbox &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Photo ${index + 1} of ${count} for ${address}`}
            className="fixed inset-0 z-[600] flex h-dvh max-h-dvh flex-col overflow-hidden bg-ink/95"
          >
            <div className="flex shrink-0 items-center justify-between px-5 py-4 text-white">
              <p className="text-small tabular-nums">
                {index + 1} / {count}
              </p>
              <button
                type="button"
                onClick={() => setLightbox(false)}
                className="rounded-full p-2 transition-colors hover:bg-white/10"
                aria-label="Close gallery"
                autoFocus
              >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M18 6 6 18M6 6l12 12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </button>
            </div>

            {/* min-h-0 is required so the flex child can shrink below the image's
                intrinsic height — otherwise tall flyers push the nav off-screen. */}
            <div
              className="relative mx-4 mb-[max(1rem,env(safe-area-inset-bottom))] min-h-0 flex-1 touch-pan-y [container-type:size]"
              onTouchStart={onTouchStart}
              onTouchEnd={onTouchEnd}
            >
              <LightboxSlide
                key={`${index}-${current.url}`}
                src={current.url}
                alt={`${address} — photo ${index + 1}`}
                onUnavailable={() => markFailed(current.url)}
                onSize={setPhotoSize}
              />
              {/* Over the photo, halfway up: the bottom corners belong to the
                  chat bubble. The box is as wide as the photo is drawn. */}
              {count > 1 && (
                <div
                  className="pointer-events-none absolute inset-y-0 left-1/2 flex min-w-40 max-w-full -translate-x-1/2 items-center justify-between px-3"
                  style={{
                    width: photoSize
                      ? `min(100cqw, ${photoSize.width}px, calc(100cqh * ${photoSize.width / photoSize.height}))`
                      : "100%",
                  }}
                >
                  <GalleryNav label="Previous photo" onClick={() => go(-1)} direction="left" />
                  <GalleryNav label="Next photo" onClick={() => go(1)} direction="right" />
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

/** Photo count chip on the hero; on phones it doubles as the "see all" cue. */
function PhotoCount({ count }: { count: number }) {
  return (
    <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-ink/75 px-2.5 py-1 text-[12px] font-medium tabular-nums text-white backdrop-blur-sm">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" strokeWidth="1.8" />
        <path d="m3 16 5-5 4 4 3-3 6 6" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      </svg>
      {count === 1 ? "1 photo" : (
        <>
          <span className="sm:hidden">View all {count} photos</span>
          <span className="hidden sm:inline">{count} photos</span>
        </>
      )}
    </span>
  );
}

/**
 * Native <img> keyed per slide. Avoids next/image holding the previous bitmap
 * while a new remote listing photo streams in.
 */
function LightboxSlide({
  src,
  alt,
  onUnavailable,
  onSize,
}: {
  src: string;
  alt: string;
  onUnavailable?: () => void;
  onSize?: (size: { width: number; height: number }) => void;
}) {
  return (
    <div className="flex h-full min-h-0 w-full items-center justify-center">
      {/* eslint-disable-next-line @next/next/no-img-element -- lightbox needs instant src swaps */}
      <img
        key={src}
        src={src}
        alt={alt}
        decoding="async"
        fetchPriority="high"
        referrerPolicy="no-referrer"
        onError={() => onUnavailable?.()}
        onLoad={(event) => {
          const { naturalWidth: width, naturalHeight: height } = event.currentTarget;
          if (width > 0 && height > 0) onSize?.({ width, height });
        }}
        className="h-auto w-auto max-h-full max-w-full object-contain"
      />
    </div>
  );
}

function GalleryNav({
  label,
  onClick,
  direction,
}: {
  label: string;
  onClick: () => void;
  direction: "left" | "right";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={cn(
        "pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full border border-white/40 bg-ink/60 text-white backdrop-blur-sm",
        "transition-colors hover:bg-ink/80",
      )}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d={direction === "left" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"}
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
