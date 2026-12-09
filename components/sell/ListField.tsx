import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

/** Stacked label-above-control field used on /sell/list (matches home-evaluation). */
export function ListField({
  label,
  htmlFor,
  required,
  error,
  hint,
  className,
  children,
}: {
  label: string;
  htmlFor?: string;
  required?: boolean;
  error?: string | null;
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("min-w-0 space-y-1.5", className)}>
      <label htmlFor={htmlFor} className="block text-[14px] font-semibold leading-snug text-ink">
        {label}
        {required && (
          <span className="ml-0.5 text-negative" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      <p
        className={cn(
          "min-h-5 text-caption leading-snug",
          error ? "text-negative" : hint ? "text-ink-subtle" : "invisible",
        )}
        role={error ? "alert" : undefined}
      >
        {error || hint || "\u00a0"}
      </p>
    </div>
  );
}

/**
 * Section card on /sell/list. With `step`, the header carries the section's
 * number and the card is an anchor (`id`) for the progress panel's links.
 */
export function ListCard({
  id,
  step,
  title,
  description,
  children,
  footer,
}: {
  id?: string;
  step?: number;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={id ? `${id}-title` : undefined}
      className="min-w-0 max-w-full scroll-mt-28 overflow-x-clip rounded-surface border border-line bg-surface shadow-card"
    >
      <div className="flex items-start gap-3 rounded-t-surface border-b border-line bg-surface-alt px-4 py-3.5 sm:px-5">
        {step ? (
          <span
            aria-hidden="true"
            className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-navy text-[13px] font-bold text-white"
          >
            {step}
          </span>
        ) : null}
        <div className="min-w-0">
          <h2 id={id ? `${id}-title` : undefined} className="text-[16px] font-semibold leading-snug tracking-[-0.01em] text-ink">
            {title}
          </h2>
          {description && <p className="mt-0.5 text-[13px] text-ink-muted">{description}</p>}
        </div>
      </div>
      <div className="min-w-0 space-y-5 overflow-x-clip px-4 py-4 sm:px-5 sm:py-5">
        {children}
      </div>
      {footer}
    </section>
  );
}
