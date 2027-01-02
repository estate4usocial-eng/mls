import { PoweredByRealtor } from "@/components/legal/PoweredByRealtor";
import { brokerageName } from "@/lib/utils/brokerageName";
import { cn } from "@/lib/utils/cn";

/**
 * The credit every listing card carries: "Listed by …" in full and in the
 * card's own text colour, and where the listing comes from. A CREA DDF®
 * listing shows the "Powered by REALTOR.ca" mark linked to it there; any other
 * names PropTx / TRREB.
 *
 * - `variant="line"`: a plain line, for rows.
 * - `variant="panel"`: the card's footer, under a hairline, with the MLS®
 *   number on the right.
 *
 * `reserveSpace` keeps the space when the feed has no brokerage, so cards in
 * the same grid row stay aligned.
 */
export function ListingBrokerage({
  name,
  mls,
  realtorUrl,
  className,
  reserveSpace = false,
  tone = "default",
  variant = "line",
}: {
  name: string | null | undefined;
  /** MLS® number shown on the right of the panel. */
  mls?: string | null;
  /** The listing on REALTOR.ca, for DDF® listings. */
  realtorUrl: string | null | undefined;
  className?: string;
  reserveSpace?: boolean;
  /** "inverse" for cards on a dark background. */
  tone?: "default" | "inverse";
  variant?: "line" | "panel";
}) {
  const brokerage = brokerageName(name);
  const mlsNumber = mls?.trim();
  const inverse = tone === "inverse";
  const source = realtorUrl ? (
    <PoweredByRealtor href={realtorUrl} onDark={inverse} />
  ) : (
    <span className={inverse ? "text-white/70" : "text-ink-muted"}>Source: PropTx MLS® / TRREB</span>
  );

  if (variant === "panel") {
    if (!brokerage && !mlsNumber && !reserveSpace) return null;
    return (
      <div
        className={cn(
          "space-y-2 border-t pt-3 text-caption leading-snug",
          inverse ? "border-white/10 text-white/85" : "border-line text-ink",
          className,
        )}
      >
        <p className="break-words">{brokerage ? `Listed by ${brokerage}` : "Brokerage not provided"}</p>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          {source}
          {mlsNumber ? <p className="tabular-nums">MLS® {mlsNumber}</p> : null}
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-1 text-caption leading-snug",
        inverse ? "text-white/85" : "text-ink",
        className,
      )}
    >
      {brokerage ? <p className="break-words">Listed by {brokerage}</p> : null}
      {source}
    </div>
  );
}
