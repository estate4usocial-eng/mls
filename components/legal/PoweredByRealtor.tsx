import { REALTOR_BADGE } from "@/lib/legal/notices";
import { cn } from "@/lib/utils/cn";

/**
 * CREA's "Powered by: REALTOR.ca" mark, linked to this listing there. Required
 * on every display of a DDF® listing: at least 90 px wide, never recoloured or
 * stretched. z-10 keeps it clickable above a card's stretched link.
 */
export function PoweredByRealtor({
  href,
  onDark = false,
  width = 92,
  className,
}: {
  href: string;
  /** The mark is dark artwork: give it a light plate on a dark card. */
  onDark?: boolean;
  width?: number;
  className?: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Powered by: REALTOR.ca. See this listing on REALTOR.ca"
      className={cn("relative z-10 inline-block shrink-0", onDark && "rounded bg-white px-1.5 py-1", className)}
    >
      {/* CREA's own file, as their rules ask; next/image would rewrite it. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={REALTOR_BADGE.src}
        alt={REALTOR_BADGE.alt}
        width={width}
        loading="lazy"
        decoding="async"
        style={{ width, height: "auto" }}
      />
    </a>
  );
}
