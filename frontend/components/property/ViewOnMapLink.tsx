import Link from "next/link";
import { cn } from "@/lib/utils/cn";

/**
 * "View on map": opens map search on this listing with its preview card
 * open. `bar` matches the listing action buttons (Share, Compare…); `solid`
 * is the stronger navy button used in a page header.
 */
export function ViewOnMapLink({
  href,
  variant = "bar",
  className,
}: {
  href: string;
  variant?: "bar" | "solid";
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-control px-3.5 text-caption transition-colors",
        variant === "solid"
          ? "bg-navy font-semibold text-white hover:bg-navy-deep"
          : "border border-line bg-surface font-medium text-ink hover:border-navy hover:text-navy",
        className,
      )}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M9 4v14M15 6v14" stroke="currentColor" strokeWidth="1.6" />
      </svg>
      View on map
    </Link>
  );
}
