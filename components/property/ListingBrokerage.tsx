import { cn } from "@/lib/utils/cn";

/**
 * "Listed by …" line for listing cards (board rules ask for the listing
 * brokerage next to MLS® listings). One line, truncated, with the full name in
 * the tooltip.
 *
 * `reserveSpace` keeps an empty line when the feed has no brokerage, so cards
 * in the same grid row keep their specs aligned.
 */
export function ListingBrokerage({
  name,
  className,
  reserveSpace = false,
  tone = "default",
}: {
  name: string | null | undefined;
  className?: string;
  reserveSpace?: boolean;
  /** "inverse" for cards on a dark background. */
  tone?: "default" | "inverse";
}) {
  const brokerage = name?.trim();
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
        tone === "inverse" ? "text-white/50" : "text-ink-muted",
        className,
      )}
      title={`Listed by ${brokerage}`}
    >
      Listed by {brokerage}
    </p>
  );
}
