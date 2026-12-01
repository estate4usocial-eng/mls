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
      <label htmlFor={htmlFor} className="block text-caption font-semibold text-ink">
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
          "h-5 truncate text-caption",
          error ? "text-negative" : hint ? "text-ink-subtle" : "invisible",
        )}
        role={error ? "alert" : undefined}
      >
        {error || hint || "\u00a0"}
      </p>
    </div>
  );
}

/** Section card shell matching home-evaluation property details. */
export function ListCard({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="rounded-surface border border-line bg-surface shadow-card">
      <div className="rounded-t-surface border-b border-line bg-surface-alt px-4 py-3 sm:px-5">
        <h2 className="text-small font-semibold text-ink">{title}</h2>
        {description && (
          <p className="mt-0.5 text-caption text-ink-muted">{description}</p>
        )}
      </div>
      <div className="space-y-5 px-4 py-4 sm:px-5 sm:py-5">{children}</div>
      {footer}
    </div>
  );
}
