"use client";

import {
  forwardRef,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { studioSelect, studioSelectShell } from "@/components/studio/chrome";
import { cn } from "@/lib/utils/cn";

function Chevron({ className }: { className?: string }) {
  return (
    <svg
      className={cn("pointer-events-none h-3.5 w-3.5 shrink-0 text-studio-muted", className)}
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M4 6l4 4 4-4"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Shared Studio dropdown — boxy, navy focus, chevron.
 * Use for forms and table cells. Prefer StudioToolbarSelect for list toolbars.
 */
export const StudioSelect = forwardRef<HTMLSelectElement, ComponentPropsWithoutRef<"select">>(
  function StudioSelect({ className, children, ...props }, ref) {
    return (
      <div className={cn("relative min-w-0", className)}>
        <select ref={ref} className={cn(studioSelect, "pr-9")} {...props}>
          {children}
        </select>
        <Chevron className="absolute right-2.5 top-1/2 -translate-y-1/2" />
      </div>
    );
  },
);

export type StudioSelectOption = { value: string; label: string };

type MenuCoords = { top: number; left: number; width: number; openUp: boolean };

function useFixedMenu(open: boolean, triggerRef: React.RefObject<HTMLElement | null>) {
  const [coords, setCoords] = useState<MenuCoords | null>(null);

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      return;
    }
    function place() {
      const el = triggerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const estimated = 220;
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUp = spaceBelow < estimated && rect.top > spaceBelow;
      setCoords({
        top: openUp ? rect.top - 4 : rect.bottom + 4,
        left: rect.left,
        width: Math.max(rect.width, 11 * 16),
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
  }, [open, triggerRef]);

  return coords;
}

/** Compact labeled select for list toolbars (Sort, Status) — custom menu, not native OS popup. */
export function StudioToolbarSelect({
  label,
  value,
  options,
  onChange,
  className,
  "aria-label": ariaLabel,
}: {
  label: string;
  value: string;
  options: StudioSelectOption[];
  onChange: (value: string) => void;
  className?: string;
  "aria-label"?: string;
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const coords = useFixedMenu(open, triggerRef);
  const selected = options.find((option) => option.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    function onPointer(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        const menu = document.getElementById(menuId);
        if (menu && menu.contains(event.target as Node)) return;
        setOpen(false);
      }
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

  useEffect(() => {
    if (!open) return;
    const index = Math.max(
      0,
      options.findIndex((option) => option.value === value),
    );
    setActiveIndex(index);
  }, [open, options, value]);

  return (
    <div className={cn("relative", className)} ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className={studioSelectShell}
        aria-label={ariaLabel || label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <span className="shrink-0 text-studio-muted">{label}</span>
        <span className="min-w-0 truncate font-medium text-studio-ink">{selected?.label}</span>
        <Chevron />
      </button>
      {open && coords
        ? createPortal(
            <ul
              id={menuId}
              role="listbox"
              aria-label={ariaLabel || label}
              className="fixed z-[80] max-h-64 overflow-auto rounded-md border border-studio-input bg-white py-1 shadow-lg"
              style={{
                top: coords.openUp ? undefined : coords.top,
                bottom: coords.openUp ? window.innerHeight - coords.top : undefined,
                left: coords.left,
                minWidth: coords.width,
              }}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  setActiveIndex((i) => (i + 1) % options.length);
                } else if (event.key === "ArrowUp") {
                  event.preventDefault();
                  setActiveIndex((i) => (i - 1 + options.length) % options.length);
                } else if (event.key === "Enter") {
                  event.preventDefault();
                  const option = options[activeIndex];
                  if (option) {
                    onChange(option.value);
                    setOpen(false);
                    triggerRef.current?.focus();
                  }
                }
              }}
            >
              {options.map((option, index) => {
                const active = option.value === value;
                return (
                  <li key={option.value} role="option" aria-selected={active}>
                    <button
                      type="button"
                      className={cn(
                        "flex w-full px-3 py-2 text-left text-caption text-studio-ink hover:bg-studio-hover focus:bg-navy-tint focus:outline-none",
                        (active || index === activeIndex) && "bg-navy-tint",
                        active && "font-medium text-navy",
                      )}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => {
                        onChange(option.value);
                        setOpen(false);
                        triggerRef.current?.focus();
                      }}
                    >
                      {option.label}
                    </button>
                  </li>
                );
              })}
            </ul>,
            document.body,
          )
        : null}
    </div>
  );
}

export function StudioSelectField({
  label,
  hint,
  children,
  htmlFor,
  className,
}: {
  label: string;
  hint?: string;
  htmlFor?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label htmlFor={htmlFor} className={cn("block text-small font-medium text-ink", className)}>
      {label}
      <div className="mt-1.5">{children}</div>
      {hint ? <span className="mt-1 block font-normal text-caption text-ink-muted">{hint}</span> : null}
    </label>
  );
}
