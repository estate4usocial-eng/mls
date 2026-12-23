import { Skeleton } from "@/components/ui/States";

/**
 * Loading and failure states for the property page's client-fetched sections.
 * The heading stays in place so the page doesn't jump when data arrives, and
 * a failure says so (with a retry) instead of pretending there is no data.
 */
export function PanelSkeleton({
  title,
  rows = 2,
  className,
}: {
  title: string;
  rows?: number;
  className?: string;
}) {
  return (
    <section className={className} role="status" aria-live="polite" aria-label={`Loading ${title.toLowerCase()}`}>
      <h2 className="mb-3 text-[18px] font-semibold text-ink">{title}</h2>
      <div className="space-y-3">
        {Array.from({ length: rows }, (_, i) => (
          <Skeleton key={i} className={i === 0 ? "h-5 w-2/3" : "h-20 w-full"} />
        ))}
      </div>
    </section>
  );
}

export function PanelError({
  title,
  onRetry,
  retrying = false,
  className,
}: {
  title: string;
  onRetry: () => void;
  retrying?: boolean;
  className?: string;
}) {
  return (
    <section className={className}>
      <h2 className="mb-3 text-[18px] font-semibold text-ink">{title}</h2>
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface-alt px-4 py-3 text-[14px] text-ink-muted">
        <span>We couldn&apos;t load this just now.</span>
        <button
          type="button"
          onClick={onRetry}
          disabled={retrying}
          className="rounded-control border border-line bg-surface px-3 py-1.5 text-[13px] font-medium text-ink hover:bg-surface-alt disabled:opacity-60"
        >
          {retrying ? "Retrying…" : "Try again"}
        </button>
      </div>
    </section>
  );
}
