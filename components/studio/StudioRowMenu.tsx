"use client";

import Link from "next/link";
import { MoreHorizontal } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils/cn";

export type StudioRowAction =
  | { type: "link"; label: string; href: string; external?: boolean }
  | { type: "button"; label: string; onClick: () => void; tone?: "danger" | "default" };

type MenuCoords = { top: number; right: number; openUp: boolean };

export function StudioRowMenu({ actions, label = "Row actions" }: { actions: StudioRowAction[]; label?: string }) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useLayoutEffect(() => {
    // Closed: nothing to place. Stale coords are harmless, the menu only renders while open,
    // and this layout effect replaces them before the next paint.
    if (!open) return;
    function place() {
      const el = triggerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const estimated = actions.length * 36 + 12;
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUp = spaceBelow < estimated && rect.top > spaceBelow;
      setCoords({
        top: openUp ? rect.top - 4 : rect.bottom + 4,
        right: window.innerWidth - rect.right,
        openUp,
      });
    }
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open, actions.length]);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: MouseEvent) {
      const target = event.target as Node;
      if (rootRef.current?.contains(target)) return;
      const menu = document.getElementById(menuId);
      if (menu?.contains(target)) return;
      setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    window.addEventListener("mousedown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, menuId]);

  // Keyboard users land on the highlighted item, so the arrow keys work at once.
  useEffect(() => {
    if (!open || !coords) return;
    const items = document.getElementById(menuId)?.querySelectorAll<HTMLElement>('[role="menuitem"]');
    items?.[activeIndex]?.focus();
  }, [open, coords, activeIndex, menuId]);

  if (actions.length === 0) return null;

  function move(delta: number) {
    setActiveIndex((current) => (current + delta + actions.length) % actions.length);
  }

  const menu =
    open && coords
      ? createPortal(
          <ul
            id={menuId}
            role="menu"
            aria-label={label}
            className="fixed z-[80] min-w-[10rem] rounded-md border border-studio-input bg-white py-1 shadow-lg"
            style={{
              top: coords.openUp ? undefined : coords.top,
              bottom: coords.openUp ? window.innerHeight - coords.top : undefined,
              right: coords.right,
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                move(1);
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                move(-1);
              } else if (event.key === "Home") {
                event.preventDefault();
                setActiveIndex(0);
              } else if (event.key === "End") {
                event.preventDefault();
                setActiveIndex(actions.length - 1);
              }
            }}
          >
            {actions.map((action, index) => (
              <li key={action.label} role="none">
                {action.type === "link" ? (
                  <Link
                    role="menuitem"
                    href={action.href}
                    target={action.external ? "_blank" : undefined}
                    rel={action.external ? "noreferrer" : undefined}
                    tabIndex={index === activeIndex ? 0 : -1}
                    className={cn(
                      "block px-3 py-2 text-caption text-studio-ink hover:bg-studio-hover focus:bg-navy-tint focus:outline-none",
                      index === activeIndex && "bg-navy-tint",
                    )}
                    onClick={() => setOpen(false)}
                    onMouseEnter={() => setActiveIndex(index)}
                  >
                    {action.label}
                  </Link>
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    tabIndex={index === activeIndex ? 0 : -1}
                    className={cn(
                      "block w-full px-3 py-2 text-left text-caption hover:bg-studio-hover focus:bg-navy-tint focus:outline-none",
                      action.tone === "danger" ? "text-studio-danger" : "text-studio-ink",
                      index === activeIndex && "bg-navy-tint",
                    )}
                    onClick={() => {
                      setOpen(false);
                      action.onClick();
                    }}
                    onMouseEnter={() => setActiveIndex(index)}
                  >
                    {action.label}
                  </button>
                )}
              </li>
            ))}
          </ul>,
          document.body,
        )
      : null;

  return (
    <div className="relative flex justify-end" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="grid h-8 w-8 place-items-center rounded-md text-studio-muted hover:bg-studio-hover hover:text-studio-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => {
          setOpen((value) => !value);
          setActiveIndex(0);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            setOpen(true);
            setActiveIndex(0);
          }
        }}
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden />
      </button>
      {menu}
    </div>
  );
}

export function StudioAvatar({ name }: { name: string }) {
  const initial = (name.trim()[0] || "?").toUpperCase();
  return (
    <span
      className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-navy-tint text-[0.65rem] font-semibold text-navy"
      title={name}
      aria-hidden="true"
    >
      {initial}
    </span>
  );
}

export function StudioMetaTag({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border border-studio-input bg-white px-2 py-0.5 text-caption text-studio-muted",
        className,
      )}
    >
      {children}
    </span>
  );
}
