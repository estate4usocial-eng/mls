"use client";

import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";
import { NumberBadge } from "./Badge";

export type SectionNavItem = { id: string; label: string };

/** Scroll container of the Studio shell (`<main id="main">`). */
function scrollRoot() {
  return typeof document === "undefined" ? null : document.getElementById("main");
}

/** Tracks which section is in view inside the Studio's scrolling main column. */
export function useActiveSection(ids: string[]) {
  const [active, setActive] = useState(ids[0] ?? "");
  const key = ids.join("|");

  useEffect(() => {
    const elements = key
      .split("|")
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (!elements.length) return;

    const visible = new Map<string, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.set(entry.target.id, entry.boundingClientRect.top);
          else visible.delete(entry.target.id);
        }
        if (visible.size) {
          const [first] = [...visible.entries()].sort((a, b) => a[1] - b[1]);
          setActive(first[0]);
        }
      },
      { root: scrollRoot(), rootMargin: "-80px 0px -55% 0px", threshold: 0 },
    );
    elements.forEach((el) => observer.observe(el));

    // The last sections can't scroll to the top; at the bottom, mark the last one.
    const root = scrollRoot();
    const last = elements[elements.length - 1].id;
    const onScroll = () => {
      if (root && root.scrollTop + root.clientHeight >= root.scrollHeight - 4) setActive(last);
    };
    root?.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      observer.disconnect();
      root?.removeEventListener("scroll", onScroll);
    };
  }, [key]);

  return [active, setActive] as const;
}

/**
 * Scroll the Studio's main column (only) so a section sits just below the
 * sticky editor header. `scrollIntoView` is avoided on purpose: it also
 * scrolls every clipped ancestor, which shoved the whole console frame up
 * when the last section could not reach the top.
 */
function jumpTo(id: string) {
  const el = document.getElementById(id);
  const root = scrollRoot();
  if (!el || !root) return;
  const header = root.querySelector<HTMLElement>("[data-studio-sticky-header]");
  const chips = root.querySelector<HTMLElement>("[data-studio-chip-nav]");
  const chipsH = chips && chips.offsetParent ? chips.offsetHeight : 0;
  const offset = (header?.offsetHeight ?? 0) + chipsH + 16;
  const top = el.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop - offset;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  root.scrollTo({ top: Math.max(0, top), behavior: reduce ? "auto" : "smooth" });
  // Move focus for keyboard and screen-reader users without a second scroll.
  if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "-1");
  el.focus({ preventScroll: true });
}

/**
 * Numbered section index (reference `.side`). Sticky card on desktop; on
 * smaller screens it becomes a horizontally scrolling strip of chips.
 */
export function SectionNav({
  items,
  title = "Sections",
  note,
  className,
}: {
  items: SectionNavItem[];
  title?: string;
  note?: ReactNode;
  className?: string;
}) {
  const [active, setActive] = useActiveSection(items.map((item) => item.id));

  function go(id: string) {
    setActive(id);
    jumpTo(id);
  }

  return (
    <>
      {/* Desktop: sticky card */}
      <nav
        aria-label={title}
        className={cn(
          "sticky top-[calc(var(--studio-header-h,0px)+18px)] hidden max-h-[calc(100dvh-var(--studio-header-h,0px)-7rem)] overflow-y-auto rounded-studio-card border border-studio-line bg-white p-[17px] shadow-studio lg:block",
          className,
        )}
      >
        <h3 className="mx-2 mb-[13px] mt-0.5 text-caption font-semibold uppercase tracking-[0.1em] text-studio-muted">
          {title}
        </h3>
        <ul className="space-y-0.5">
          {items.map((item, index) => {
            const isActive = item.id === active;
            return (
              <li key={item.id}>
                <a
                  href={`#${item.id}`}
                  aria-current={isActive ? "location" : undefined}
                  onClick={(event) => {
                    event.preventDefault();
                    go(item.id);
                  }}
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg px-[9px] py-2.5 text-small no-underline transition-colors",
                    isActive
                      ? "bg-studio-accent-soft font-bold text-studio-ink"
                      : "text-[#555] hover:bg-studio-accent-soft hover:text-studio-ink",
                  )}
                >
                  <NumberBadge value={index + 1} active={isActive} />
                  <span className="min-w-0 truncate">{item.label}</span>
                </a>
              </li>
            );
          })}
        </ul>
        {note ? (
          <div className="mt-[15px] border-t border-studio-line px-[7px] pb-0.5 pt-3.5 text-caption text-studio-muted">{note}</div>
        ) : null}
      </nav>

      {/* Tablet / phone: scrolling chip strip */}
      <nav data-studio-chip-nav aria-label={title} className="studio-no-print sticky top-[var(--studio-header-h,0px)] z-10 -mx-4 overflow-x-auto border-b border-studio-line/60 bg-studio-paper/95 px-3 py-2 backdrop-blur-md sm:-mx-[34px] sm:px-[30px] lg:hidden">
        <ul className="flex w-max gap-1.5 px-1">
          {items.map((item, index) => {
            const isActive = item.id === active;
            return (
              <li key={item.id}>
                <a
                  href={`#${item.id}`}
                  aria-current={isActive ? "location" : undefined}
                  onClick={(event) => {
                    event.preventDefault();
                    go(item.id);
                  }}
                  className={cn(
                    "flex h-9 items-center gap-2 whitespace-nowrap rounded-full border px-3 text-caption font-medium transition-colors",
                    isActive
                      ? "border-studio-ink bg-studio-ink text-white"
                      : "border-studio-line bg-white text-studio-ink-soft hover:bg-studio-accent-soft",
                  )}
                >
                  <span className="tabular-nums opacity-70">{String(index + 1).padStart(2, "0")}</span>
                  {item.label}
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}

/** Thin gold completion bar (reference `.progress`). `value` is 0–1. */
export function FormProgress({ value, label, className }: { value: number; label?: string; className?: string }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div
        role="progressbar"
        aria-label={label ?? "Completion"}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className="h-[5px] min-w-0 flex-1 overflow-hidden rounded-[9px] bg-[#e9e7e2]"
      >
        <span className="block h-full bg-studio-accent transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>
      <span className="shrink-0 text-[0.6875rem] font-semibold tabular-nums text-studio-muted">{pct}%</span>
    </div>
  );
}
