"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

/**
 * A horizontally scrolling list with previous / next buttons on its edges, so
 * people on a mouse can tell it scrolls and move through it. The buttons
 * fade out at either end and disappear when everything already fits.
 */
export function ScrollRail({
  label,
  className,
  listClassName,
  children,
}: {
  /** Names the list for screen readers, e.g. "Trending communities". */
  label: string;
  className?: string;
  /** Classes for the scrolling `<ul>` (gap, snap, padding). */
  listClassName?: string;
  children: ReactNode;
}) {
  const listRef = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ prev: false, next: false });

  const measure = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setEdges({ prev: el.scrollLeft > 4, next: el.scrollLeft < max - 4 });
  }, []);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      el.removeEventListener("scroll", measure);
      observer.disconnect();
    };
  }, [measure]);

  function step(direction: 1 | -1) {
    const el = listRef.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: direction * el.clientWidth * 0.8, behavior: reduce ? "auto" : "smooth" });
  }

  const scrollable = edges.prev || edges.next;

  return (
    <div className={cn("relative", className)}>
      <ul
        ref={listRef}
        aria-label={label}
        className={cn(
          "flex snap-x snap-mandatory overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          listClassName,
        )}
      >
        {children}
      </ul>
      {scrollable ? (
        <>
          <RailButton direction={-1} disabled={!edges.prev} onClick={() => step(-1)} />
          <RailButton direction={1} disabled={!edges.next} onClick={() => step(1)} />
        </>
      ) : null}
    </div>
  );
}

function RailButton({
  direction,
  disabled,
  onClick,
}: {
  direction: 1 | -1;
  disabled: boolean;
  onClick: () => void;
}) {
  const prev = direction === -1;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={prev ? "Scroll left" : "Scroll right"}
      className={cn(
        "absolute top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-surface/95 text-ink shadow-lg backdrop-blur transition-all",
        "hover:scale-105 hover:border-ink-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy/40",
        "disabled:pointer-events-none disabled:opacity-0",
        prev ? "left-0 -translate-x-1/3 sm:-translate-x-1/2" : "right-0 translate-x-1/3 sm:translate-x-1/2",
      )}
    >
      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path
          d={prev ? "M12.5 15L7.5 10L12.5 5" : "M7.5 5L12.5 10L7.5 15"}
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
