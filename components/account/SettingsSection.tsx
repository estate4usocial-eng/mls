import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

/**
 * One block of the account page: a bordered card with a header, a body, and
 * an optional footer bar that holds the status line and the action button.
 * Every section uses it so the page reads as one consistent settings screen.
 */
export function SettingsSection({
  id,
  title,
  description,
  aside,
  tone = "default",
  children,
}: {
  id: string;
  title: string;
  description?: ReactNode;
  /** Right-aligned control in the header, such as a master switch. */
  aside?: ReactNode;
  tone?: "default" | "danger";
  children: ReactNode;
}) {
  const headingId = `${id}-title`;
  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={cn(
        "scroll-mt-28 overflow-hidden rounded-surface border bg-surface",
        tone === "danger" ? "border-negative/25" : "border-line",
      )}
    >
      <header className="flex items-start justify-between gap-6 px-5 pt-5 sm:px-6 sm:pt-6">
        <div className="min-w-0">
          <h2 id={headingId} className="text-h3 text-ink">
            {title}
          </h2>
          {description && (
            <p className="mt-1 max-w-xl text-small text-ink-muted">{description}</p>
          )}
        </div>
        {aside && <div className="shrink-0 pt-0.5">{aside}</div>}
      </header>
      {children}
    </section>
  );
}

export function SettingsBody({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("px-5 py-5 sm:px-6", className)}>{children}</div>;
}

/**
 * Footer bar. `status` sits on the left (a hint, or the result of the last
 * save); the action sits on the right.
 */
export function SettingsFooter({
  status,
  tone = "default",
  children,
}: {
  status?: ReactNode;
  tone?: "default" | "danger";
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t px-5 py-3.5 sm:px-6",
        tone === "danger" ? "border-negative/20 bg-negative-soft/50" : "border-line bg-surface-alt",
      )}
    >
      <div className="min-w-0 text-caption text-ink-muted">{status}</div>
      {children && <div className="ml-auto flex shrink-0 items-center gap-3">{children}</div>}
    </div>
  );
}

/** Result of the last action, shown in a footer's status slot. */
export function FormStatus({
  error,
  notice,
  fallback,
}: {
  error?: string | null;
  notice?: string | null;
  fallback?: ReactNode;
}) {
  if (error) {
    return (
      <p role="alert" className="text-negative">
        {error}
      </p>
    );
  }
  if (notice) {
    return (
      <p role="status" className="text-positive">
        {notice}
      </p>
    );
  }
  return <>{fallback}</>;
}
