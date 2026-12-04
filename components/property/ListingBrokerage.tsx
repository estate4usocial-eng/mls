import { cn } from "@/lib/utils/cn";

/**
 * "Listed by …" for listing cards (board rules ask for the listing brokerage
 * next to MLS® listings).
 *
 * - `variant="line"`: one muted, truncated line.
 * - `variant="panel"`: a small attribution strip at the foot of a card, with
 *   the brokerage highlighted and the MLS® number beside it.
 *
 * `reserveSpace` keeps the space when the feed has no brokerage, so cards in
 * the same grid row stay aligned.
 */
export function ListingBrokerage({
  name,
  mls,
  className,
  reserveSpace = false,
  tone = "default",
  variant = "line",
}: {
  name: string | null | undefined;
  /** MLS® number shown on the right of the panel. */
  mls?: string | null;
  className?: string;
  reserveSpace?: boolean;
  /** "inverse" for cards on a dark background. */
  tone?: "default" | "inverse";
  variant?: "line" | "panel";
}) {
  const brokerage = name?.trim();
  const mlsNumber = mls?.trim();
  const inverse = tone === "inverse";

  if (variant === "panel") {
    if (!brokerage && !mlsNumber && !reserveSpace) return null;
    return (
      <div
        className={cn(
          "flex min-h-[3rem] items-center gap-2.5 rounded-xl px-3 py-2",
          inverse ? "bg-white/[0.07] ring-1 ring-white/10" : "bg-surface-alt ring-1 ring-line-soft",
          className,
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "flex h-7 w-7 shrink-0 items-center justify-center rounded-full",
            inverse ? "bg-gold/15 text-gold" : "bg-navy/[0.07] text-navy",
          )}
        >
          <BuildingIcon />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <p
              className={cn(
                "text-[10px] font-semibold uppercase leading-none tracking-[0.1em]",
                inverse ? "text-white/45" : "text-ink-subtle",
              )}
            >
              Listed by
            </p>
            {mlsNumber && (
              <span
                className={cn(
                  "truncate text-[10px] font-medium tabular-nums leading-none",
                  inverse ? "text-white/45" : "text-ink-subtle",
                )}
                title={`MLS® ${mlsNumber}`}
              >
                MLS® {mlsNumber}
              </span>
            )}
          </div>
          <p
            className={cn(
              "mt-1 truncate text-caption font-semibold leading-tight",
              inverse ? "text-white/90" : "text-ink",
            )}
            title={brokerage ? `Listed by ${brokerage}` : undefined}
          >
            {brokerage || "Brokerage not provided"}
          </p>
        </div>
      </div>
    );
  }

  if (!brokerage) {
    return reserveSpace ? (
      <p aria-hidden="true" className={cn("text-caption", className)}>
        &nbsp;
      </p>
    ) : null;
  }
  return (
    <p
      className={cn(
        "truncate text-caption",
        inverse ? "text-white/50" : "text-ink-muted",
        className,
      )}
      title={`Listed by ${brokerage}`}
    >
      Listed by {brokerage}
    </p>
  );
}

function BuildingIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M2.5 14h11M4 14V3.5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1V14M10 6.5h1.5a1 1 0 0 1 1 1V14M6 5h2M6 7.5h2M6 10h2"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
