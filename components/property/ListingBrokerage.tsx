import { brokerageName } from "@/lib/utils/brokerageName";
import { cn } from "@/lib/utils/cn";

/**
 * "Listed by …" for listing cards (board rules ask for the listing brokerage
 * next to MLS® listings).
 *
 * - `variant="line"`: one muted, truncated line.
 * - `variant="panel"`: the card's footer. A hairline, then the brokerage on
 *   the left and the MLS® number on the right, in quiet type so it credits
 *   the office without competing with the price and address.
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
  const brokerage = brokerageName(name);
  const mlsNumber = mls?.trim();
  const inverse = tone === "inverse";

  if (variant === "panel") {
    if (!brokerage && !mlsNumber && !reserveSpace) return null;
    return (
      <div
        className={cn(
          "flex items-baseline justify-between gap-4 border-t pt-3 text-caption leading-snug",
          inverse ? "border-white/10" : "border-line",
          className,
        )}
      >
        <p className="min-w-0 truncate" title={brokerage ? `Listed by ${brokerage}` : undefined}>
          {brokerage ? (
            <>
              <span className={inverse ? "text-white/45" : "text-ink-subtle"}>Listed by </span>
              <span className={cn("font-medium", inverse ? "text-white/85" : "text-ink-muted")}>{brokerage}</span>
            </>
          ) : (
            <span className={inverse ? "text-white/35" : "text-ink-subtle"}>Brokerage not provided</span>
          )}
        </p>
        {mlsNumber ? (
          <p
            className={cn(
              "shrink-0 tabular-nums tracking-[0.01em]",
              inverse ? "text-white/40" : "text-ink-subtle",
            )}
          >
            MLS® {mlsNumber}
          </p>
        ) : null}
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
