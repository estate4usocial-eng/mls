"use client";

import type { MouseEvent, ReactNode } from "react";
import { PendingLink, useIsActiveHref } from "@/components/navigation/PendingNavigation";
import { cn } from "@/lib/utils/cn";

/**
 * One page link. Client-side so the clicked number highlights at once and the
 * results show a skeleton while the page loads (PendingNavigation); still a
 * real link for crawlers and new tabs.
 */
export function PaginationLink({
  href,
  label,
  current = false,
  numbered = false,
  className,
  children,
}: {
  href: string;
  label: string;
  current?: boolean;
  /** Page numbers highlight when clicked; the ← → arrows never do. */
  numbered?: boolean;
  className: string;
  children: ReactNode;
}) {
  const pendingActive = useIsActiveHref(href, current);
  const active = numbered ? pendingActive : false;

  // The links sit under the results. Next keeps the scroll position while the
  // page is still visible, and the shorter loading skeleton then left people at
  // the footer, so a page change starts again from the top of the results.
  function scrollToTop(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  return (
    <PendingLink
      href={href}
      scroll={false}
      onClick={scrollToTop}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      className={cn(
        className,
        active ? "border-navy bg-navy text-white" : "border-line text-ink hover:border-navy",
      )}
    >
      {children}
    </PendingLink>
  );
}
