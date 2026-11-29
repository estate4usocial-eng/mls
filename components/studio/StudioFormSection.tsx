"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

/**
 * Progressive-disclosure section for Studio editors.
 * Primary sections start open; advanced ones can start collapsed.
 */
export function StudioFormSection({
  title,
  description,
  children,
  defaultOpen = true,
  badge,
  className,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  defaultOpen?: boolean;
  badge?: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();
  const labelId = useId();

  return (
    <section className={cn("overflow-hidden rounded-xl border border-[#e3e3e3] bg-white shadow-sm", className)}>
      <h2 className="m-0">
        <button
          type="button"
          id={labelId}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((value) => !value)}
          className="flex w-full items-start gap-3 px-4 py-3.5 text-left hover:bg-[#fafbfb] sm:px-5"
        >
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-[0.9375rem] font-semibold text-[#202223]">{title}</span>
              {badge}
            </span>
            {description ? <span className="mt-0.5 block text-caption text-[#6d7175]">{description}</span> : null}
          </span>
          <ChevronDown
            className={cn("mt-0.5 h-4 w-4 shrink-0 text-[#6d7175] transition-transform", open && "rotate-180")}
            aria-hidden
          />
        </button>
      </h2>
      <div
        id={panelId}
        role="region"
        aria-labelledby={labelId}
        hidden={!open}
        className="space-y-4 border-t border-[#e3e3e3] px-4 py-4 sm:px-5"
      >
        {children}
      </div>
    </section>
  );
}
