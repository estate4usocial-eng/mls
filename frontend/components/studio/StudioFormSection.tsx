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
    <section className={cn("min-w-0 overflow-hidden rounded-studio-card border border-studio-line bg-white shadow-studio", className)}>
      <h2 className="m-0">
        <button
          type="button"
          id={labelId}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((value) => !value)}
          className="group flex w-full items-start gap-3 px-[17px] py-4 text-left transition-colors hover:bg-studio-hover/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-studio-accent-dark sm:px-6 sm:py-5"
        >
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-[1.0625rem] font-[650] leading-snug tracking-[-0.02em] text-studio-ink">{title}</span>
              {badge}
            </span>
            {description ? <span className="mt-1 block text-small font-normal text-studio-muted">{description}</span> : null}
          </span>
          <span
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-studio-line bg-white text-studio-muted transition-colors group-hover:border-studio-input group-hover:text-studio-ink"
            aria-hidden
          >
            <ChevronDown className={cn("h-4 w-4 transition-transform duration-200", open && "rotate-180")} />
          </span>
        </button>
      </h2>
      <div
        id={panelId}
        role="region"
        aria-labelledby={labelId}
        hidden={!open}
        className="space-y-4 border-t border-studio-line-soft px-[17px] pb-5 pt-4 sm:px-6 sm:pb-6 sm:pt-5"
      >
        {children}
      </div>
    </section>
  );
}
