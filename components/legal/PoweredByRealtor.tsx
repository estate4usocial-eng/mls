"use client";

import { useEffect, useRef, useState } from "react";
import { REALTOR_BADGE } from "@/lib/legal/notices";
import { cn } from "@/lib/utils/cn";

/**
 * CREA's "Powered by: REALTOR.ca" mark, linked to this listing there. Required
 * on every display of a DDF® listing: at least 90 px wide, never recoloured or
 * stretched. z-10 keeps it clickable above a card's stretched link. Should
 * REALTOR.ca not serve the file, the same words show as text.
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
  const image = useRef<HTMLImageElement>(null);
  const [failed, setFailed] = useState(false);

  // It may have failed before React was listening for onError.
  useEffect(() => {
    const node = image.current;
    if (node?.complete && node.naturalWidth === 0) node.decode().catch(() => setFailed(true));
  }, []);

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Powered by: REALTOR.ca. See this listing on REALTOR.ca"
      className={cn("relative z-10 inline-block shrink-0", onDark && "rounded bg-white px-1.5 py-1", className)}
    >
      {failed ? (
        <span className={cn("whitespace-nowrap", onDark ? "text-ink" : "text-inherit")}>
          Powered by: <strong className="font-semibold">REALTOR.ca</strong>
        </span>
      ) : (
        // CREA's own file, as their rules ask; next/image would rewrite it.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={image}
          src={REALTOR_BADGE.src}
          alt={REALTOR_BADGE.alt}
          width={width}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          style={{ width, height: "auto" }}
        />
      )}
    </a>
  );
}
