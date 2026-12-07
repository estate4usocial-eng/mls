"use client";

import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

/**
 * Sticky detail tabs, matching HomeAtlasUI's property page.
 *
 * The bar sits under the site header. Tabs scroll sideways on a narrow
 * screen; the Watch / Share / tour actions wrap onto their own row so they
 * are never clipped. Estimates, schools and community only render data the
 * catalogue actually has — sample school ratings from the reference are not
 * reproduced. Climate Risk on Overview is location-based (Open-Meteo CMIP6).
 *
 * Visited panels stay mounted (hidden when inactive) so local UI state —
 * e.g. mortgage calculator inputs on Comparables — survives tab switches.
 *
 * A link to `#<tab id>` anywhere on the page (e.g. "See pricing" in the
 * header) opens that tab and brings its panel into view.
 */
export interface PropertyTab {
  id: string;
  label: string;
  /** Hidden entirely when false — an empty tab is worse than no tab. */
  available?: boolean;
  content: ReactNode;
}

export function PropertyTabs({
  tabs,
  actions,
  hero,
  lead,
  aside,
  footnote,
}: {
  tabs: PropertyTab[];
  /** Watch, share, tour, compare and WhatsApp. Wraps under the tabs on small screens. */
  actions?: ReactNode;
  /** Full-width photo gallery above the two-column body. */
  hero?: ReactNode;
  /** Price header under the gallery. Stays in the main column beside the aside. */
  lead?: ReactNode;
  /** Schedule-viewing column. Stacks under the tabs below the `lg` breakpoint. */
  aside?: ReactNode;
  footnote?: ReactNode;
}) {
  const visible = tabs.filter((tab) => tab.available !== false);
  const initialId = visible[0]?.id;
  const [active, setActive] = useState(initialId);
  const [visited, setVisited] = useState<ReadonlySet<string>>(
    () => new Set(initialId ? [initialId] : []),
  );
  const barRef = useRef<HTMLDivElement>(null);
  const panelsRef = useRef<HTMLDivElement>(null);

  const onHash = useEffectEvent(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (!visible.some((tab) => tab.id === id)) return;
    selectTab(id, true);
    // Drop the hash so the same link works again (and Back stays on the page).
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  });

  useEffect(() => {
    const handler = () => onHash();
    window.addEventListener("hashchange", handler);
    return () => window.removeEventListener("hashchange", handler);
  }, []);

  if (visible.length === 0) return null;

  const current = visible.find((tab) => tab.id === active) ?? visible[0];

  /** `reveal`: also scroll down to the panels when they are below the fold. */
  function selectTab(id: string, reveal = false) {
    // Scrolled past the start of the panels (e.g. deep in Overview)? Jump back
    // to where the content begins, just under the sticky bar. Otherwise the
    // page shrinks to the shorter (or still loading) tab and the browser
    // leaves the visitor at the footer.
    const bar = barRef.current?.getBoundingClientRect();
    const panels = panelsRef.current?.getBoundingClientRect();
    if (bar && panels && (panels.top < bar.bottom || reveal)) {
      window.scrollTo({ top: window.scrollY + panels.top - bar.bottom - 16, behavior: reveal ? "smooth" : "instant" });
    }
    setActive(id);
    setVisited((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }

  return (
    <div className="mt-2 min-w-0 sm:mt-3">
      <div ref={barRef} className="sticky top-[72px] z-40 max-w-full overflow-x-clip border-b border-line bg-surface lg:top-20">
        <div className="container-page flex min-w-0 flex-col lg:flex-row lg:items-center lg:justify-between">
          <div
            role="tablist"
            aria-label="Property details"
            className="flex min-w-0 max-w-full flex-1 overflow-x-auto overscroll-x-contain [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {visible.map((tab) => {
              const selected = tab.id === current.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  id={`tab-${tab.id}`}
                  aria-selected={selected}
                  aria-controls={`panel-${tab.id}`}
                  onClick={() => selectTab(tab.id)}
                  className={cn(
                    "shrink-0 cursor-pointer whitespace-nowrap border-b-2 px-3.5 py-3.5 text-[13px] font-medium transition-colors sm:px-5 sm:py-4",
                    selected
                      ? "border-navy text-navy"
                      : "border-transparent text-ink-muted hover:text-ink",
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
          {actions && (
            <div className="flex min-w-0 max-w-full shrink-0 flex-wrap items-center gap-2 pb-3 lg:flex-nowrap lg:py-0 lg:pl-4">
              {actions}
            </div>
          )}
        </div>
      </div>

      <div className="container-page min-w-0 overflow-x-clip py-6 sm:py-8">
        {hero ? <div className="mb-6 min-w-0 sm:mb-8">{hero}</div> : null}
        <div className="grid min-w-0 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0">
            {lead && <div className="mb-8">{lead}</div>}
            <div ref={panelsRef} aria-hidden className="h-0" />
            {/*
              Several panel sections carry their own `mt-10` from when they
              were stacked down one long page. Inside a panel that margin is
              dead space, so the first child has it removed here.
              Mount each visited panel once and hide inactive ones so inputs
              (mortgage calculator, notes, …) are not reset on tab change.
            */}
            {visible.map((tab) => {
              if (!visited.has(tab.id)) return null;
              const selected = tab.id === current.id;
              return (
                <div
                  key={tab.id}
                  role="tabpanel"
                  id={`panel-${tab.id}`}
                  aria-labelledby={`tab-${tab.id}`}
                  hidden={!selected}
                  className="[&>*:first-child]:mt-0 [&>section:first-child]:mt-0"
                >
                  {tab.content}
                </div>
              );
            })}
            {footnote}
          </div>

          {aside && (
            <aside className="lg:sticky lg:top-[9.25rem] lg:h-fit">{aside}</aside>
          )}
        </div>
      </div>
    </div>
  );
}
