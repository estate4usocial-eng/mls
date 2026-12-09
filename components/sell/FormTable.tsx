import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

/** Dense spreadsheet-style form section — header band + divided rows. */
export function FormSection({
  title,
  children,
  className,
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("border border-line bg-surface shadow-card", className)}>
      <div className="border-b border-line bg-surface-alt px-3 py-1.5 sm:px-3.5">
        <h3 className="text-caption font-semibold uppercase tracking-wide text-ink-muted">
          {title}
        </h3>
      </div>
      <div className="divide-y divide-line">{children}</div>
    </section>
  );
}

const labelBand =
  "flex items-center bg-surface-alt px-3 py-2 text-small font-medium text-ink sm:border-r sm:border-line";

/** Fixed-height message slot — avoids layout shift when hint/error toggles. */
function FieldMessage({
  error,
  hint,
}: {
  error?: string | null;
  hint?: string;
}) {
  const text = error || hint || "\u00a0";
  return (
    <p
      className={cn(
        "mt-1 h-5 truncate text-caption",
        error ? "text-negative" : hint ? "text-ink-subtle" : "invisible",
      )}
      role={error ? "alert" : undefined}
    >
      {text}
    </p>
  );
}

/** Full-width label | control row. */
export function FormRow({
  label,
  htmlFor,
  required,
  error,
  hint,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  required?: boolean;
  error?: string | null;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid min-w-0 max-w-full grid-cols-1 sm:grid-cols-[11.5rem_minmax(0,1fr)]",
        className,
      )}
    >
      <label htmlFor={htmlFor} className={labelBand}>
        <span>
          {label}
          {required && (
            <span className="ml-0.5 text-negative" aria-hidden="true">
              *
            </span>
          )}
        </span>
      </label>
      <div className="min-w-0 px-3 py-1.5 sm:px-3.5">
        {children}
        <FieldMessage error={error} hint={hint} />
      </div>
    </div>
  );
}

/** Multi-field band — each cell is label | control like a data table. */
export function FormCells({
  children,
  columns = 3,
}: {
  children: ReactNode;
  columns?: 2 | 3 | 4;
}) {
  return (
    <div
      className={cn(
        "grid min-w-0 max-w-full grid-cols-1 divide-y divide-line",
        columns === 2 && "md:grid-cols-2 md:divide-x md:divide-y-0",
        columns === 3 && "md:grid-cols-3 md:divide-x md:divide-y-0",
        columns === 4 && "sm:grid-cols-2 xl:grid-cols-4 xl:divide-x xl:divide-y-0",
      )}
    >
      {children}
    </div>
  );
}

/** One cell inside FormCells. */
export function FormCell({
  label,
  htmlFor,
  required,
  error,
  hint,
  children,
}: {
  label: string;
  htmlFor?: string;
  required?: boolean;
  error?: string | null;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="grid min-w-0 grid-cols-[6.75rem_minmax(0,1fr)] items-stretch">
      <label htmlFor={htmlFor} className={cn(labelBand, "text-caption")}>
        <span>
          {label}
          {required && (
            <span className="ml-0.5 text-negative" aria-hidden="true">
              *
            </span>
          )}
        </span>
      </label>
      <div className="min-w-0 px-2.5 py-1.5">
        {children}
        <FieldMessage error={error} hint={hint} />
      </div>
    </div>
  );
}

/** @deprecated Prefer FormCells — kept as alias during migration. */
export const FormFieldGrid = FormCells;
