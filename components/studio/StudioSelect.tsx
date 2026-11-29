"use client";

import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { studioSelect, studioSelectShell } from "@/components/studio/chrome";
import { cn } from "@/lib/utils/cn";

function Chevron() {
  return (
    <svg
      className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6d7175]"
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
 * Use for forms and table cells. Prefer StudioNavSelect for URL-driven filters.
 */
export const StudioSelect = forwardRef<HTMLSelectElement, ComponentPropsWithoutRef<"select">>(
  function StudioSelect({ className, children, ...props }, ref) {
    return (
      <div className={cn("relative min-w-0", className)}>
        <select ref={ref} className={studioSelect} {...props}>
          {children}
        </select>
        <Chevron />
      </div>
    );
  },
);

/** Compact labeled select for list toolbars (Sort, Status). */
export function StudioToolbarSelect({
  label,
  children,
  className,
  ...props
}: ComponentPropsWithoutRef<"select"> & { label: string }) {
  return (
    <label className={cn(studioSelectShell, className)}>
      <span className="shrink-0 text-[#6d7175]">{label}</span>
      <span className="relative min-w-0">
        <select
          aria-label={props["aria-label"] || label}
          className="max-w-[11rem] cursor-pointer appearance-none bg-transparent py-0.5 pr-5 text-small text-[#202223] focus:outline-none"
          {...props}
        >
          {children}
        </select>
        <Chevron />
      </span>
    </label>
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
