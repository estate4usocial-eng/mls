import Link from "next/link";
import type { ReactNode } from "react";
import { Banner, Card, CardHeader, PageHeader } from "@/components/studio/ui";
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
  return (
    <div className={cn("space-y-5", className)}>
      <PageHeader
        eyebrow={kicker}
        title={title}
        description={description}
        meta={meta}
        actions={toolbar ?? actions}
      >
        {filters ? (
          <div className="rounded-studio-card border border-studio-line bg-white p-3 shadow-studio">
            <StudioFilterBar>{filters}</StudioFilterBar>
          </div>
        ) : null}
        {note}
      </PageHeader>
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
    <span className="inline-flex h-9 max-w-full items-center gap-1.5 rounded-lg border border-dashed border-studio-input bg-white px-2.5 text-caption text-studio-ink">
      <span className="shrink-0 text-studio-muted">{label}:</span>
      <span className="min-w-0 truncate font-medium">{value}</span>
      {onClear ? (
        <button
          type="button"
          onClick={onClear}
          className="ml-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md text-studio-subtle hover:bg-studio-hover hover:text-studio-ink"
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
    <Link href={href} className="inline-flex items-center gap-1.5 text-caption font-medium text-studio-muted hover:text-studio-ink">
      <span aria-hidden="true">←</span>
      {children}
    </Link>
  );
}

export function StudioAlert({ children }: { children: ReactNode }) {
  return (
    <Banner tone="critical">{children}</Banner>
  );
}

/** Callout for status messages across Studio surfaces. */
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
      {children}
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
    <div className="flex flex-col items-center justify-center rounded-studio-card border border-dashed border-[#d3d0c9] bg-studio-soft px-6 py-12 text-center">
      <span className="mb-3 grid h-10 w-10 place-items-center rounded-full bg-studio-chip text-studio-muted" aria-hidden>
        ∅
      </span>
      <h2 className="text-[1.0625rem] font-[650] tracking-[-0.02em] text-studio-ink">{title}</h2>
      {children ? (
        <p className="mt-1.5 max-w-sm text-balance text-small leading-relaxed text-studio-muted">{children}</p>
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
    <Card className={className}>
      {title || action ? <CardHeader title={title ?? ""} description={description} actions={action} /> : null}
      <div className={title || action ? "mt-4" : undefined}>{children}</div>
    </Card>
  );
}

/** Titled section card. */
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
      <CardHeader title={title} description={subtitle} />
      <div className="mt-4">{children}</div>
    </Card>
  );
}

export function StudioSegment({ label, children }: { label: string; children: ReactNode }) {
  return (
    <nav aria-label={label} className="flex flex-wrap gap-0.5 rounded-[10px] border border-studio-line bg-studio-line-soft p-0.5">
      {children}
    </nav>
  );
}

export function segmentItem(active: boolean) {
  return cn(
    "rounded-lg px-3 py-1.5 text-caption font-semibold transition-colors",
    active ? "bg-white text-studio-ink shadow-[0_1px_2px_rgb(0_0_0/0.08)]" : "text-studio-muted hover:text-studio-ink",
  );
}

/** Compact select used in page toolbars (alias of the shared Studio select). */
export const studioFilter =
  "h-9 w-full cursor-pointer appearance-none rounded-lg border border-studio-input bg-white px-3 pr-9 text-small text-studio-ink focus:border-studio-accent-dark focus:outline-none focus:ring-[3px] focus:ring-studio-accent/15 disabled:cursor-not-allowed disabled:opacity-60";

/** Full-width / form select — same boxy control as toolbar filters. */
export const studioSelect = studioFilter;

/** Labeled toolbar shell around a compact select (Status / Sort). */
export const studioSelectShell =
  "inline-flex h-9 max-w-full cursor-pointer items-center gap-1.5 rounded-lg border border-studio-input bg-white px-2.5 text-caption font-medium text-studio-ink transition-colors hover:bg-studio-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-studio-accent-dark";

/** Boxy search field — use everywhere in Studio lists (not pills). */
export const studioSearch =
  "h-9 w-full rounded-lg border border-studio-input bg-white px-3 text-small text-studio-ink placeholder:text-studio-subtle focus:border-navy focus:bg-white focus:outline-none focus:ring-2 focus:ring-navy/20 sm:w-56";

/** Primary search/submit control next to list search fields. */
export const studioSearchButton =
  "inline-flex h-9 shrink-0 items-center justify-center rounded-studio-control bg-studio-ink px-3.5 text-caption font-semibold text-white hover:bg-black disabled:opacity-60";

/** Ghost text/action used for Clear filters — boxy, never a pill. */
export const studioClearLink =
  "inline-flex h-9 items-center rounded-lg px-2.5 text-caption font-medium text-studio-muted hover:bg-studio-hover hover:text-studio-ink";

/** Compact count / status badge. */
export const studioBadge =
  "inline-flex h-7 items-center rounded-full bg-studio-chip px-2.5 text-caption font-semibold text-studio-ink-soft";

export const studioTableWrap =
  "overflow-x-auto rounded-studio-card border border-studio-line bg-white shadow-studio";

export const studioTable = "w-full border-collapse text-left text-small";

export const studioTh =
  "border-b border-studio-line bg-studio-soft px-3 py-3 text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-studio-muted sm:px-4";

export const studioTd = "border-b border-studio-line-soft px-3 py-3 align-middle sm:px-4";

/** Hoverable data row — use on `<tr>` in list tables. */
export const studioTr = "transition-colors hover:bg-studio-hover/80";

/** Horizontal bleed that matches the shell's main padding. */
export const studioCanvasBleed = "-mx-4 px-4 sm:-mx-[34px] sm:px-[34px]";

/** Pulls a bar flush with the scrolling canvas. */
export const studioStickyTop = `sticky top-0 z-20 -mt-4 border-b border-studio-line bg-studio-paper/95 backdrop-blur-md sm:-mt-7 ${studioCanvasBleed}`;
