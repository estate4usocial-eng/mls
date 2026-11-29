"use client";

import Link from "next/link";
import { MoreHorizontal } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

export type StudioRowAction =
  | { type: "link"; label: string; href: string; external?: boolean }
  | { type: "button"; label: string; onClick: () => void; tone?: "danger" | "default" };

export function StudioRowMenu({ actions, label = "Row actions" }: { actions: StudioRowAction[]; label?: string }) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    function onPointer(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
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
  }, [open]);

  if (actions.length === 0) return null;

  function move(delta: number) {
    setActiveIndex((current) => {
      const next = (current + delta + actions.length) % actions.length;
      return next;
    });
  }

  return (
    <div className="relative flex justify-end" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="grid h-8 w-8 place-items-center rounded-md text-[#6d7175] hover:bg-[#f6f6f7] hover:text-[#202223] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008060]"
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
      {open ? (
        <ul
          id={menuId}
          role="menu"
          aria-label={label}
          className="absolute right-0 top-[calc(100%+0.25rem)] z-20 min-w-[10rem] rounded-md border border-[#c9cccf] bg-white py-1 shadow-lg"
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
                    "block px-3 py-2 text-caption text-[#202223] hover:bg-[#f6f6f7] focus:bg-[#f1f8f5] focus:outline-none",
                    index === activeIndex && "bg-[#f1f8f5]",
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
                    "block w-full px-3 py-2 text-left text-caption hover:bg-[#f6f6f7] focus:bg-[#f1f8f5] focus:outline-none",
                    action.tone === "danger" ? "text-[#d72c0d]" : "text-[#202223]",
                    index === activeIndex && "bg-[#f1f8f5]",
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
        </ul>
      ) : null}
    </div>
  );
}

export function StudioAvatar({ name }: { name: string }) {
  const initial = (name.trim()[0] || "?").toUpperCase();
  return (
    <span
      className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-navy-tint text-[0.65rem] font-semibold text-navy"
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
        "inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2 py-0.5 text-caption text-ink-muted",
        className,
      )}
    >
      {children}
    </span>
  );
}
