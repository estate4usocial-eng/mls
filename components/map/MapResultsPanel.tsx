"use client";

import { SoldUnlockButtons } from "@/components/sold/SoldUnlockButtons";
import Link from "next/link";
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import {
  MapListingCard,
  MapListingSkeletons,
} from "@/components/map/MapListingCard";
import { MapFilters } from "@/components/map/MapFilters";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button, LinkButton } from "@/components/ui/Button";
import { clearListingFilters } from "@/lib/map/mapChips";
import { DEFAULT_SCHOOL_RADIUS_KM } from "@/lib/api/schools";
import {
  LISTING_SORTS,
  RELEVANCE_SORT,
  type ListingQuery,
  type ListingSort,
  type PropertySummary,
} from "@/lib/types/domain";
import { cn } from "@/lib/utils/cn";
import { MAP_PAGE_SIZE } from "@/lib/queries/map";
import { useOtherTypes } from "@/lib/queries/properties";
import { buildListingHref } from "@/lib/utils/searchParams";

export type SheetSnap = "peek" | "mid" | "full";

/**
 * Mobile sheet heights (vh). Peek is a fallback until the header chrome is
 * measured — at peek the listing list is hidden so only filters stay visible.
 */
export const SNAP_VH: Record<SheetSnap, number> = {
  peek: 20,
  mid: 50,
  full: 85,
};

const SNAP_ORDER: SheetSnap[] = ["peek", "mid", "full"];

function snapVh(snap: SheetSnap, peekPx: number | null): number {
  if (snap === "peek" && peekPx != null && typeof window !== "undefined") {
    return (peekPx / window.innerHeight) * 100;
  }
  return SNAP_VH[snap];
}

function snapHeightPx(snap: SheetSnap, peekPx: number | null): number {
  if (snap === "peek" && peekPx != null) return peekPx;
  return (SNAP_VH[snap] / 100) * window.innerHeight;
}

function snapHeightCss(snap: SheetSnap, peekPx: number | null): string {
  if (snap === "peek" && peekPx != null) return `${peekPx}px`;
  return `${SNAP_VH[snap]}vh`;
}

function heightToSnap(
  heightPx: number,
  velocityY: number,
  peekPx: number | null,
): SheetSnap {
  const vh = (heightPx / window.innerHeight) * 100;
  const points = SNAP_ORDER.map((snap) => ({ snap, vh: snapVh(snap, peekPx) }));
  // Flick: negative velocity = finger up = expand; positive = collapse.
  // Threshold ~350px/s feels snappy on phones without needing a long swipe.
  if (velocityY < -0.35) {
    const above = points.find((p) => p.vh > vh + 1.5);
    if (above) return above.snap;
  }
  if (velocityY > 0.35) {
    const below = [...points].reverse().find((p) => p.vh < vh - 1.5);
    if (below) return below.snap;
  }
  return points.reduce((best, p) =>
    Math.abs(p.vh - vh) < Math.abs(snapVh(best, peekPx) - vh) ? p.snap : best,
    "peek" as SheetSnap,
  );
}

/**
 * Results column for map search — desktop aside or mobile bottom sheet.
 */
export function MapResultsPanel({
  query,
  onChange,
  countLabel,
  properties,
  clustered,
  loading,
  refreshing,
  error,
  soldAuthRequired = false,
  polygon,
  filtered,
  total,
  hasMore,
  loadingMore,
  failedMore,
  paused,
  onLoadMore,
  activeId,
  selectedId,
  onActivate,
  onShowOnMap,
  rowRefs,
  listRef,
  onZoomIn,
  onZoomOut,
  onWidenSchool,
  mobile,
  sheetSnap,
  onSheetSnap,
  onSheetHeightChange,
  listCollapsed,
  onToggleCollapse,
  dragHandle,
}: {
  query: ListingQuery;
  onChange: (next: ListingQuery) => void;
  countLabel: string;
  properties: PropertySummary[];
  clustered: boolean;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  /** Logged-out sold map search: results are locked cards; show a sign-in note above them. */
  soldAuthRequired?: boolean;
  polygon: boolean;
  filtered: boolean;
  total: number | null;
  hasMore: boolean;
  loadingMore: boolean;
  failedMore: boolean;
  paused: boolean;
  onLoadMore: () => void;
  activeId: string | null;
  selectedId: string | null;
  onActivate: (id: string | null) => void;
  onShowOnMap: (property: PropertySummary) => void;
  rowRefs: RefObject<Map<string, HTMLElement> | null>;
  listRef: RefObject<HTMLUListElement | null>;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onWidenSchool: () => void;
  mobile: boolean;
  sheetSnap: SheetSnap;
  onSheetSnap: (snap: SheetSnap) => void;
  /** Live sheet height in px — used to keep map overlays above the drawer. */
  onSheetHeightChange?: (px: number) => void;
  listCollapsed: boolean;
  onToggleCollapse: () => void;
  dragHandle?: ReactNode;
}) {
  const listingsHref = buildListingHref({ ...query, view: undefined });
  const sortOptions = query.semantic
    ? [RELEVANCE_SORT, ...LISTING_SORTS]
    : LISTING_SORTS;
  const [dragging, setDragging] = useState(false);
  const [peekPx, setPeekPx] = useState<number | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const sheetRef = useRef<HTMLElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startY: number;
    startHeight: number;
    height: number;
    lastY: number;
    lastT: number;
    velocityY: number;
  } | null>(null);
  const rafRef = useRef<number | null>(null);
  const peekPxRef = useRef<number | null>(null);
  peekPxRef.current = peekPx;

  const applySheetHeight = (px: number, withTransition: boolean) => {
    const node = sheetRef.current;
    if (!node) return;
    node.style.transition = withTransition
      ? "height 420ms cubic-bezier(0.32, 0.72, 0, 1)"
      : "none";
    node.style.height = `${Math.round(px)}px`;
  };

  // Size peek to the filters chrome. Only refresh while collapsed — mid/full
  // headers are taller (sort control) and must not rewrite the peek target.
  useEffect(() => {
    if (!mobile) {
      setPeekPx(null);
      return;
    }
    const el = headerRef.current;
    if (!el) return;
    const measure = () => {
      if (sheetSnap !== "peek" && peekPxRef.current != null) return;
      setPeekPx(el.offsetHeight);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [mobile, countLabel, sheetSnap]);

  // Sync CSS height when snap/peek change outside of an active drag.
  // Height is owned by the DOM (not React style) so drag frames stay smooth.
  useEffect(() => {
    if (!mobile || dragging) return;
    applySheetHeight(snapHeightPx(sheetSnap, peekPx), true);
  }, [mobile, sheetSnap, peekPx, dragging]);

  // Tell the map column how tall the sheet is (skip mid-drag to avoid jank).
  useEffect(() => {
    if (!mobile || !onSheetHeightChange || dragging) return;
    if (typeof window === "undefined") return;
    onSheetHeightChange(snapHeightPx(sheetSnap, peekPx));
  }, [mobile, sheetSnap, peekPx, dragging, onSheetHeightChange]);

  const onHandlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!mobile) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const startHeight =
      sheetRef.current?.getBoundingClientRect().height ??
      snapHeightPx(sheetSnap, peekPx);
    dragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startHeight,
      height: startHeight,
      lastY: event.clientY,
      lastT: performance.now(),
      velocityY: 0,
    };
    setDragging(true);
    applySheetHeight(startHeight, false);
  };

  const onHandlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const now = performance.now();
    const dt = Math.max(now - drag.lastT, 8);
    const dy = event.clientY - drag.lastY;
    // Blend recent samples so a flick still reads after a short pause at the end.
    const sample = dy / dt;
    drag.velocityY = drag.velocityY * 0.65 + sample * 0.35;
    drag.lastY = event.clientY;
    drag.lastT = now;
    const min = snapHeightPx("peek", peekPx);
    const max = snapHeightPx("full", peekPx);
    const next = Math.min(
      max,
      Math.max(min, drag.startHeight - (event.clientY - drag.startY)),
    );
    drag.height = next;
    if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      applySheetHeight(next, false);
    });
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Already released.
    }
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const next = heightToSnap(drag.height, drag.velocityY, peekPx);
    const target = snapHeightPx(next, peekPx);
    dragRef.current = null;
    applySheetHeight(target, true);
    setDragging(false);
    if (next !== sheetSnap) onSheetSnap(next);
  };

  const body = (
    <>
      <header ref={headerRef} className="shrink-0 border-b border-line px-4 py-3 sm:px-5">
        {mobile && (
          <div
            role="slider"
            aria-label="Resize results sheet"
            aria-valuemin={snapVh("peek", peekPx)}
            aria-valuemax={SNAP_VH.full}
            aria-valuenow={snapVh(sheetSnap, peekPx)}
            aria-valuetext={
              sheetSnap === "peek"
                ? "Collapsed"
                : sheetSnap === "mid"
                  ? "Half screen"
                  : "Expanded"
            }
            tabIndex={0}
            onKeyDown={(event) => {
              if (event.key === "ArrowUp") {
                event.preventDefault();
                const i = SNAP_ORDER.indexOf(sheetSnap);
                if (i < SNAP_ORDER.length - 1) onSheetSnap(SNAP_ORDER[i + 1]);
              } else if (event.key === "ArrowDown") {
                event.preventDefault();
                const i = SNAP_ORDER.indexOf(sheetSnap);
                if (i > 0) onSheetSnap(SNAP_ORDER[i - 1]);
              }
            }}
            onPointerDown={onHandlePointerDown}
            onPointerMove={onHandlePointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            className="touch-none -mx-4 -mt-3 mb-1 flex w-[calc(100%+2rem)] cursor-grab flex-col items-center py-3.5 active:cursor-grabbing"
          >
            <span className="h-1.5 w-11 rounded-full bg-ink-subtle/80" />
          </div>
        )}

        {/* Title row: what is on the map, plus list view / hide list. */}
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-gold-deep">
              Map search
            </p>
            <h1
              className="mt-1 line-clamp-2 text-[15px] font-semibold leading-snug tracking-tight text-ink sm:text-[17px]"
              aria-live="polite"
            >
              {countLabel}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <Link
              href={listingsHref}
              title="Show these homes as a list"
              className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-caption font-semibold text-ink-soft transition-colors hover:bg-surface-alt hover:text-navy"
            >
              <ListIcon />
              <span className="hidden sm:inline">List view</span>
            </Link>
            {!mobile && (
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-pressed={listCollapsed}
                aria-label="Hide results list"
                title="Hide list"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-surface-alt hover:text-navy"
              >
                <CollapseIcon collapsed={false} />
              </button>
            )}
          </div>
        </div>

        {/* Toolbar: one row of matching pills. */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <MapFilters
            query={query}
            onChange={onChange}
            onOpenChange={(open) => {
              // Filters portal above the list; tuck the list away so they
              // don't stack as two competing bottom sheets.
              if (mobile && open) onSheetSnap("peek");
            }}
          />
          {(!mobile || sheetSnap !== "peek") && (
            <div className="relative ml-auto min-w-0">
              <label className="sr-only" htmlFor="map-list-sort">
                Sort by
              </label>
              <SortIcon />
              <select
                id="map-list-sort"
                value={query.sort ?? (query.semantic ? "relevance" : "newest")}
                onChange={(event) =>
                  onChange({ ...query, sort: event.target.value as ListingSort })
                }
                className="h-9 max-w-[13rem] cursor-pointer appearance-none truncate rounded-full border border-line bg-surface pl-8 pr-8 text-caption font-semibold text-ink outline-none transition-colors hover:border-navy focus:border-navy focus:ring-2 focus:ring-navy/10"
              >
                {sortOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <ChevronIcon />
            </div>
          )}
        </div>
      </header>

      <ul
        ref={listRef}
        aria-busy={loading || undefined}
        className={cn(
          "min-h-0 flex-1 overflow-y-auto overscroll-contain transition-opacity duration-200",
          // Peek is filters chrome only — keep the first listing off-screen.
          mobile && sheetSnap === "peek" && "hidden",
          refreshing && "pointer-events-none opacity-50",
        )}
        onMouseLeave={() => onActivate(null)}
      >
        {soldAuthRequired && (
          <li className="list-none px-4 pt-4 sm:px-5">
            <SoldSignInNote />
          </li>
        )}

        {properties.length === 0 && loading && (
          <MapListingSkeletons count={8} />
        )}

        {properties.length === 0 && !loading && (
          <MapEmptyState
            clustered={clustered}
            query={query}
            polygon={polygon}
            filtered={filtered}
            error={error}
            onElsewhere={mobile && sheetSnap === "peek" ? () => onSheetSnap("mid") : undefined}
            onZoomIn={onZoomIn}
            onZoomOut={onZoomOut}
            onWidenSchool={onWidenSchool}
            onClearFilters={() => onChange(clearListingFilters(query))}
            onClearArea={() =>
              onChange({
                ...query,
                polygon: undefined,
                schoolLabel: undefined,
                schoolKm: undefined,
                schoolBoundary: undefined,
              })
            }
          />
        )}

        {properties.length > 0 && properties.length < 5 && !loading && !clustered && (
          <li className="border-b border-line-soft bg-surface-alt/40 px-5 py-2.5 text-caption text-ink-muted">
            Only {properties.length} home{properties.length === 1 ? "" : "s"} here.{" "}
            {filtered ? (
              <button
                type="button"
                className="font-medium text-navy underline-offset-2 hover:underline"
                onClick={() => onChange(clearListingFilters(query))}
              >
                Clear filters
              </button>
            ) : (
              <button
                type="button"
                className="font-medium text-navy underline-offset-2 hover:underline"
                onClick={onZoomOut}
              >
                Zoom out
              </button>
            )}{" "}
            to see more.
          </li>
        )}

        {properties.map((property) => (
          <li key={property.id}>
            <MapListingCard
              ref={(node) => {
                const map = rowRefs.current;
                if (!map) return;
                if (node) map.set(property.id, node);
                else map.delete(property.id);
              }}
              property={property}
              active={property.id === activeId || property.id === selectedId}
              onActivate={() => onActivate(property.id)}
              onShowOnMap={
                property.latitude !== null && property.longitude !== null
                  ? () => onShowOnMap(property)
                  : null
              }
            />
          </li>
        ))}

        {!clustered && properties.length > 0 && (
          <ListFoot
            listRef={listRef}
            loaded={properties.length}
            total={total ?? properties.length}
            hasMore={hasMore}
            loadingMore={loadingMore}
            failed={failedMore}
            paused={paused}
            onLoadMore={onLoadMore}
          />
        )}
      </ul>
    </>
  );

  if (mobile) {
    return (
      <aside
        ref={(node) => {
          sheetRef.current = node;
          // First paint before effects — avoid a 0-height flash.
          if (node && !node.style.height) {
            node.style.height = snapHeightCss(sheetSnap, peekPx);
          }
        }}
        className="absolute inset-x-0 bottom-0 z-[500] flex flex-col overflow-hidden rounded-t-2xl border border-line bg-surface shadow-pop"
        style={{ willChange: dragging ? "height" : undefined }}
      >
        {body}
      </aside>
    );
  }

  return (
    <aside className="relative flex h-full min-h-0 w-full flex-col overflow-hidden border-l border-line bg-surface">
      {dragHandle}
      {body}
    </aside>
  );
}

function MapEmptyState({
  clustered,
  query,
  polygon,
  filtered,
  error,
  onElsewhere,
  onZoomIn,
  onZoomOut,
  onWidenSchool,
  onClearFilters,
  onClearArea,
}: {
  clustered: boolean;
  query: ListingQuery;
  polygon: boolean;
  filtered: boolean;
  error: string | null;
  /** The home is under another tab: opens the phone sheet, which starts collapsed. */
  onElsewhere?: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onWidenSchool: () => void;
  onClearFilters: () => void;
  onClearArea: () => void;
}) {
  // The typed home may be listed under another tab (sold, for rent, for sale).
  const { message: otherTypes } = useOtherTypes(query, !error && !clustered);
  const elsewhere = otherTypes?.description;
  const openSheet = useEffectEvent(() => onElsewhere?.());
  // Once per message, so a sheet the visitor closes stays closed.
  useEffect(() => {
    if (elsewhere) openSheet();
  }, [elsewhere]);

  if (error) {
    return (
      <li className="px-5 py-10 text-center text-small text-ink-muted">{error}</li>
    );
  }

  if (otherTypes) {
    return (
      <li className="flex flex-col items-center gap-3 px-5 py-10 text-center" role="status">
        <p className="text-small font-semibold text-ink">{otherTypes.title}</p>
        <p className="text-small text-ink-muted">{otherTypes.description}</p>
        <div className="flex flex-wrap justify-center gap-2">
          {otherTypes.links.map((link) => (
            <LinkButton key={link.href} href={link.href} variant="secondary" size="sm">
              {link.label}
            </LinkButton>
          ))}
        </div>
      </li>
    );
  }

  if (clustered) {
    return (
      <li className="flex flex-col items-center gap-3 px-5 py-10 text-center">
        <p className="text-small text-ink-muted">Zoom in to list individual homes.</p>
        <Button variant="secondary" size="sm" onClick={onZoomIn}>
          Zoom in on this area
        </Button>
      </li>
    );
  }

  if (query.schoolLabel) {
    return (
      <li className="flex flex-col items-center gap-3 px-5 py-10 text-center">
        <p className="text-small text-ink-muted">
          {query.schoolBoundary
            ? `No listings inside the attendance area for ${query.schoolLabel}.`
            : `No listings within ${query.schoolKm ?? DEFAULT_SCHOOL_RADIUS_KM} km of ${query.schoolLabel}.`}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          {!query.schoolBoundary ? (
            <Button variant="secondary" size="sm" onClick={onWidenSchool}>
              Widen to {(query.schoolKm ?? DEFAULT_SCHOOL_RADIUS_KM) + 2} km
            </Button>
          ) : null}
          <Button variant="ghost" size="sm" onClick={onClearArea}>
            Clear school
          </Button>
        </div>
      </li>
    );
  }

  if (polygon) {
    return (
      <li className="flex flex-col items-center gap-3 px-5 py-10 text-center">
        <p className="text-small text-ink-muted">
          No listings in your drawn area. Try a bigger area or fewer filters.
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          {filtered && (
            <Button variant="secondary" size="sm" onClick={onClearFilters}>
              Clear filters
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={onClearArea}>
            Clear area
          </Button>
        </div>
      </li>
    );
  }

  if (filtered) {
    return (
      <li className="flex flex-col items-center gap-3 px-5 py-10 text-center">
        <p className="text-small text-ink-muted">
          No listings here match these filters.
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button variant="secondary" size="sm" onClick={onClearFilters}>
            Clear filters
          </Button>
          <Button variant="ghost" size="sm" onClick={onZoomOut}>
            Zoom out
          </Button>
        </div>
      </li>
    );
  }

  return (
    <li className="flex flex-col items-center gap-3 px-5 py-10 text-center">
      <p className="text-small text-ink-muted">
        No listings in view. Try zooming out or panning to another area.
      </p>
      <Button variant="secondary" size="sm" onClick={onZoomOut}>
        Zoom out
      </Button>
    </li>
  );
}

function ListFoot({
  listRef,
  loaded,
  total,
  hasMore,
  loadingMore,
  failed,
  paused,
  onLoadMore,
}: {
  listRef: RefObject<HTMLUListElement | null>;
  loaded: number;
  total: number;
  hasMore: boolean;
  loadingMore: boolean;
  failed: boolean;
  paused: boolean;
  onLoadMore: () => void;
}) {
  const sentinelRef = useRef<HTMLLIElement>(null);
  const auto = hasMore && !loadingMore && !failed && !paused;

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!auto || !sentinel) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) onLoadMore();
      },
      { root: listRef.current, rootMargin: "0px 0px 600px 0px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [auto, loaded, listRef, onLoadMore]);

  const remaining = Math.max(0, total - loaded);
  const capped = !hasMore && remaining > 0;

  if (loadingMore) {
    return (
      <>
        <MapListingSkeletons count={Math.min(3, remaining) || 1} />
        <li role="status" className="sr-only">
          Loading more homes…
        </li>
      </>
    );
  }

  return (
    <li ref={sentinelRef} className="px-5 py-6 text-center text-caption text-ink-muted">
      {failed ? (
        <span className="inline-flex flex-wrap items-center justify-center gap-2" role="alert">
          Couldn&apos;t load more homes.
          <Button variant="secondary" size="sm" onClick={onLoadMore}>
            Try again
          </Button>
        </span>
      ) : hasMore ? (
        <Button variant="secondary" size="sm" onClick={onLoadMore} disabled={paused}>
          Load {Math.min(remaining, MAP_PAGE_SIZE)} more of {remaining.toLocaleString("en-CA")}
        </Button>
      ) : capped ? (
        <>
          That&apos;s the first {loaded.toLocaleString("en-CA")} of {total.toLocaleString("en-CA")}.
          Zoom in, draw an area or add a filter to browse the rest.
        </>
      ) : loaded > 10 ? (
        <>That&apos;s all {loaded.toLocaleString("en-CA")} homes.</>
      ) : null}
    </li>
  );
}

function ListIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M5.5 4h7M5.5 8h7M5.5 12h7M3 4h.01M3 8h.01M3 12h.01"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function SortIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
    >
      <path
        d="M5 3v10m0 0-2.5-2.5M5 13l2.5-2.5M11 13V3m0 0L8.5 5.5M11 3l2.5 2.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      aria-hidden="true"
      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted"
    >
      <path
        d="m3 4.5 3 3 3-3"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CollapseIcon({ collapsed }: { collapsed: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      {collapsed ? (
        <path d="M6 3.5 10 8 6 12.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path d="M10 3.5 6 8l4 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  );
}

/** Above locked sold results for signed-out viewers: why prices are hidden. */
function SoldSignInNote() {
  return (
    <div role="status" className="rounded-control border border-line bg-surface-alt px-3 py-2.5">
      <p className="text-caption text-ink">
        <span className="font-semibold">Sold prices are hidden.</span> MLS® rules require a free account
        before sold prices, dates and details can be shown.
      </p>
      <SoldUnlockButtons className="mt-2" />
    </div>
  );
}
