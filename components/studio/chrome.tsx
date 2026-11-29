import Link from "next/link";
import type { ReactNode } from "react";
import { Banner, Card, InlineStack, Text } from "@shopify/polaris";
import { cn } from "@/lib/utils/cn";

/**
 * Shared chrome for the admin console. Every screen uses the same header,
 * filters, tables, and empty states so the console reads as one tool.
 */

export function StudioPage({
  kicker,
  title,
  description,
  meta,
  actions,
  toolbar,
  filters,
  note,
  children,
  className,
}: {
  kicker?: string;
  title: string;
  description?: string;
  meta?: ReactNode;
  actions?: ReactNode;
  /** Primary CTAs on the title row (e.g. New post). */
  toolbar?: ReactNode;
  /** Filter chips / search row under the title. */
  filters?: ReactNode;
  /** Status line that stays with the title, above the page content. */
  note?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const showDescription = Boolean(description) && !filters && !toolbar;

  return (
    <div className={cn("space-y-4", className)}>
      <header className="rounded-xl border border-[#e3e3e3] bg-white px-4 py-4 shadow-sm sm:px-5">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
          <div className="min-w-0">
            {kicker ? (
              <p className="text-[0.6875rem] font-semibold uppercase tracking-wide text-[#6d7175]">{kicker}</p>
            ) : null}
            <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1", kicker && "mt-0.5")}>
              <h1 className="text-[1.375rem] font-semibold tracking-tight text-[#202223]">{title}</h1>
              {meta}
            </div>
            {showDescription ? (
              <p className="mt-1 max-w-3xl text-small text-[#6d7175]">{description}</p>
            ) : null}
          </div>
          {toolbar || actions ? (
            <div className="flex shrink-0 flex-wrap items-center gap-2">{toolbar ?? actions}</div>
          ) : null}
        </div>
        {description && (filters || toolbar) ? (
          <p className="mt-2 text-caption text-[#6d7175]">{description}</p>
        ) : null}
        {filters ? <div className="mt-3"><StudioFilterBar>{filters}</StudioFilterBar></div> : null}
        {note ? <div className="mt-3">{note}</div> : null}
      </header>
      {children}
    </div>
  );
}

export function StudioToolbar({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex shrink-0 flex-wrap items-center justify-end gap-2", className)}>{children}</div>;
}

export function StudioFilterBar({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex flex-wrap items-center gap-2", className)}>{children}</div>;
}

/** Dashed chip matching dense deployment-style filter pills. */
export function StudioFilterChip({
  label,
  value,
  onClear,
}: {
  label: string;
  value: string;
  onClear?: () => void;
}) {
  return (
    <span className="inline-flex h-9 max-w-full items-center gap-1.5 rounded-md border border-[#c9cccf] bg-white px-2.5 text-caption text-[#202223]">
      <span className="shrink-0 text-[#6d7175]">{label}:</span>
      <span className="min-w-0 truncate font-medium">{value}</span>
      {onClear ? (
        <button
          type="button"
          onClick={onClear}
          className="ml-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md text-[#8c9196] hover:bg-[#f6f6f7] hover:text-[#202223]"
          aria-label={`Clear ${label} filter`}
        >
          ×
        </button>
      ) : null}
    </span>
  );
}

export function StudioBack({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1.5 text-caption font-medium text-[#6d7175] hover:text-navy">
      <span aria-hidden="true">←</span>
      {children}
    </Link>
  );
}

export function StudioAlert({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-lg border border-[#fed3d1] bg-[#fff4f4] px-3.5 py-2.5 text-small text-[#202223]">
      {children}
    </p>
  );
}

/** Polaris-backed banner for consistent callouts across Studio surfaces. */
export function StudioBanner({
  tone = "info",
  title,
  children,
}: {
  tone?: "info" | "success" | "warning" | "critical";
  title?: string;
  children: ReactNode;
}) {
  return (
    <Banner tone={tone} title={title}>
      <Text as="p" variant="bodyMd">
        {children}
      </Text>
    </Banner>
  );
}

export function StudioEmpty({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-[#e3e3e3] bg-white px-6 py-10 text-center shadow-sm">
      <h2 className="text-[1.0625rem] font-semibold tracking-tight text-[#202223]">{title}</h2>
      {children ? (
        <p className="mt-1.5 max-w-sm text-balance text-small leading-relaxed text-[#6d7175]">{children}</p>
      ) : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function StudioPanel({
  title,
  description,
  action,
  children,
  className,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded-xl border border-[#e3e3e3] bg-white p-4 shadow-sm sm:p-5", className)}>
      {title || action ? (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {title ? <h2 className="text-[0.9375rem] font-semibold text-[#202223]">{title}</h2> : null}
            {description ? <p className="mt-1 text-small text-[#6d7175]">{description}</p> : null}
          </div>
          {action}
        </div>
      ) : null}
      <div className={title || action ? "mt-3" : undefined}>{children}</div>
    </section>
  );
}

/** Wrapper for section cards using Polaris spacing/typography defaults. */
export function StudioCardSection({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <InlineStack align="space-between" blockAlign="start" gap="400">
        <div>
          <Text as="h2" variant="headingMd">
            {title}
          </Text>
          {subtitle ? (
            <Text as="p" tone="subdued" variant="bodySm">
              {subtitle}
            </Text>
          ) : null}
        </div>
      </InlineStack>
      <div className="mt-3">{children}</div>
    </Card>
  );
}

export function StudioSegment({ label, children }: { label: string; children: ReactNode }) {
  return (
    <nav aria-label={label} className="flex flex-wrap gap-0.5 rounded-lg border border-[#c9cccf] bg-white p-0.5">
      {children}
    </nav>
  );
}

export function segmentItem(active: boolean) {
  return cn(
    "rounded-md px-2.5 py-1.5 text-caption font-medium transition-colors",
    active ? "bg-navy text-white" : "text-[#6d7175] hover:bg-[#f6f6f7] hover:text-[#202223]",
  );
}

/** Compact select used in page toolbars (alias of the shared Studio select). */
export const studioFilter =
  "h-9 w-full cursor-pointer appearance-none rounded-md border border-[#c9cccf] bg-white px-3 pr-9 text-small text-[#202223] focus:border-navy focus:outline-none focus:ring-2 focus:ring-navy/20 disabled:cursor-not-allowed disabled:opacity-60";

/** Full-width / form select — same boxy control as toolbar filters. */
export const studioSelect = studioFilter;

/** Labeled toolbar shell around a compact select (Status / Sort). */
export const studioSelectShell =
  "inline-flex h-9 max-w-full cursor-pointer items-center gap-1.5 rounded-md border border-[#c9cccf] bg-white px-2.5 text-caption font-medium text-[#202223] transition-colors hover:bg-[#f6f6f7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy";

/** Boxy search field — use everywhere in Studio lists (not pills). */
export const studioSearch =
  "h-9 w-full rounded-md border border-[#c9cccf] bg-[#f6f6f7] px-3 text-small text-[#202223] placeholder:text-[#8c9196] focus:border-navy focus:bg-white focus:outline-none focus:ring-2 focus:ring-navy/20 sm:w-56";

/** Primary search/submit control next to list search fields. */
export const studioSearchButton =
  "inline-flex h-9 shrink-0 items-center justify-center rounded-md bg-navy px-3 text-caption font-semibold text-white hover:bg-navy-deep disabled:opacity-60";

/** Ghost text/action used for Clear filters — boxy, never a pill. */
export const studioClearLink =
  "inline-flex h-9 items-center rounded-md px-2.5 text-caption font-medium text-[#6d7175] hover:bg-[#f6f6f7] hover:text-[#202223]";

/** Compact count / status badge. */
export const studioBadge =
  "inline-flex h-9 items-center rounded-md bg-navy-tint px-2.5 text-caption font-medium text-navy";

export const studioTableWrap =
  "overflow-x-auto rounded-xl border border-[#e3e3e3] bg-white shadow-sm";

export const studioTable = "w-full border-collapse text-left text-small";

export const studioTh =
  "border-b border-[#e3e3e3] bg-[#fafbfb] px-3 py-2.5 text-caption font-semibold text-[#6d7175] sm:px-4";

export const studioTd = "border-b border-[#f0f0f0] px-3 py-2.5 align-middle sm:px-4";

/** Hoverable data row — use on `<tr>` in list tables. */
export const studioTr = "transition-colors hover:bg-[#f6f6f7]/80";

/** Horizontal bleed that matches the shell's main padding. */
export const studioCanvasBleed = "-mx-3 px-3 sm:-mx-4 sm:px-4 lg:-mx-5 lg:px-5";

/** Pulls a bar flush with the scrolling canvas. */
export const studioStickyTop = `sticky top-0 z-20 -mt-5 border-b border-[#e3e3e3] bg-white/95 backdrop-blur-md sm:-mt-6 lg:-mt-6 ${studioCanvasBleed}`;
