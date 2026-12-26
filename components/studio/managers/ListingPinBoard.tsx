"use client";

import { ArrowDown, ArrowUp, ExternalLink, Home, Pin, PinOff, Search } from "lucide-react";
import type { FormEvent, ReactNode } from "react";
import { RailTabs } from "@/components/studio/pins/RailTabs";
import { useModuleGates, ViewOnlyBanner } from "@/components/studio/StudioAccessProvider";
import { StudioButton, StudioLinkButton } from "@/components/studio/StudioButton";
import { Banner, Card, CardHeader, PageHeader, StatusBadge } from "@/components/studio/ui";
import { HOMEPAGE_RAIL_SIZE, railConfig, type RailId } from "@/lib/studio/rails";
import { formatPrice, toNumber } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";

/** Fields every MLS® pin row shares (featured and high-return). */
export interface BoardListing {
  listing_key: string;
  /** Board MLS® number (what the listing page shows). The pin itself is keyed by listing_key. */
  mls_number?: string;
  address: string;
  city: string;
  list_price: string | null;
  standard_status: string;
}

export function mlsNumber(listing: BoardListing) {
  return listing.mls_number?.trim() || listing.listing_key;
}

export function listingLabel(listing: BoardListing) {
  return listing.address || mlsNumber(listing);
}

function priceText(listing: BoardListing) {
  const price = formatPrice(toNumber(listing.list_price));
  return price && price !== "—" ? price : null;
}

function listingMeta(listing: BoardListing) {
  return [listing.city || null, priceText(listing), listing.standard_status || null, `MLS® ${mlsNumber(listing)}`]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Presentational pin board for the MLS® listing rails (Featured homes, High
 * return). Matches the generic RailPinBoard: a 3-slot preview of what the
 * homepage shows, an overflow list, and a search/add card. State and API calls
 * stay in the calling manager.
 */
export function ListingPinBoard<T extends BoardListing>({
  rail,
  title,
  description,
  pins,
  results,
  isPinned,
  query,
  onQueryChange,
  submitted,
  onSearch,
  onClear,
  searching,
  busyKey,
  error,
  onAdd,
  onRemove,
  onMove,
}: {
  rail: Extract<RailId, "featured" | "high-return">;
  title: string;
  description: ReactNode;
  pins: T[];
  results: T[];
  isPinned: (row: T) => boolean;
  query: string;
  onQueryChange: (value: string) => void;
  submitted: string;
  onSearch: (event: FormEvent) => void;
  onClear: () => void;
  searching: boolean;
  busyKey: string | null;
  error: string | null;
  onAdd: (row: T) => void;
  onRemove: (row: T) => void;
  onMove: (index: number, direction: -1 | 1) => void;
}) {
  const config = railConfig(rail);
  // Pinning, unpinning and reordering save with listings.edit; without it the board is view-only.
  const canEdit = useModuleGates("listings").edit;
  const busy = busyKey !== null;
  const slots = Array.from({ length: HOMEPAGE_RAIL_SIZE }, (_, i) => pins[i] ?? null);
  const overflow = pins.slice(HOMEPAGE_RAIL_SIZE);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Homepage pins"
        title={title}
        description={description}
        meta={<StatusBadge tone={pins.length ? "accent" : "neutral"}>{pins.length} pinned</StatusBadge>}
        actions={
          <StudioLinkButton href={config.publicHref} target="_blank" rel="noopener" variant="secondary" size="md">
            View on site
            <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </StudioLinkButton>
        }
      >
        <RailTabs active={rail} />
      </PageHeader>

      {error ? <Banner tone="critical">{error}</Banner> : null}
      {canEdit ? null : <ViewOnlyBanner>You can see what is pinned, but your role can&apos;t change it.</ViewOnlyBanner>}

      <Card>
        <CardHeader
          title="Homepage rail"
          description={`The homepage shows ${HOMEPAGE_RAIL_SIZE} cards. Position 1 appears first.`}
        />
        <ol className="mt-5 grid grid-cols-1 gap-3 min-[700px]:grid-cols-3">
          {slots.map((row, index) => (
            <li key={row?.listing_key ?? `empty-${index}`} className="min-w-0">
              {row ? (
                <PinCard row={row} position={index + 1} busy={busyKey === row.listing_key}>
                  {canEdit ? (
                  <>
                  <IconBtn
                    label={`Move ${listingLabel(row)} earlier`}
                    disabled={busy || index === 0}
                    onClick={() => onMove(index, -1)}
                  >
                    <ArrowUp className="h-3.5 w-3.5 min-[700px]:-rotate-90" />
                  </IconBtn>
                  <IconBtn
                    label={`Move ${listingLabel(row)} later`}
                    disabled={busy || index === pins.length - 1}
                    onClick={() => onMove(index, 1)}
                  >
                    <ArrowDown className="h-3.5 w-3.5 min-[700px]:-rotate-90" />
                  </IconBtn>
                  <StudioButton
                    variant="danger-outline"
                    size="xs"
                    disabled={busy}
                    loading={busyKey === row.listing_key}
                    onClick={() => onRemove(row)}
                    className="ml-auto"
                  >
                    <PinOff className="h-3.5 w-3.5" aria-hidden />
                    Unpin
                  </StudioButton>
                  </>
                  ) : null}
                </PinCard>
              ) : (
                <div className="flex h-full min-h-[11rem] flex-col items-center justify-center rounded-[10px] border-[1.5px] border-dashed border-studio-input bg-studio-soft px-4 py-6 text-center">
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-white text-caption font-semibold tabular-nums text-studio-muted">
                    {index + 1}
                  </span>
                  <p className="mt-2 text-small font-semibold text-studio-ink-soft">Automatic</p>
                  <p className="mt-0.5 text-caption text-studio-muted">Filled with {config.fallback}.</p>
                </div>
              )}
            </li>
          ))}
        </ol>

        {overflow.length ? (
          <div className="mt-5 border-t border-studio-line pt-4">
            <p className="text-caption font-semibold uppercase tracking-[0.1em] text-studio-muted">
              Also pinned · shown first on the “View all” page
            </p>
            <ul className="mt-2 divide-y divide-studio-line-soft">
              {overflow.map((row, i) => {
                const index = i + HOMEPAGE_RAIL_SIZE;
                return (
                  <li
                    key={row.listing_key}
                    className={cn("flex items-center gap-3 py-2.5", busyKey === row.listing_key && "opacity-60")}
                  >
                    <span className="w-6 shrink-0 text-center text-caption font-semibold tabular-nums text-studio-muted">
                      {index + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-small font-semibold text-studio-ink">{listingLabel(row)}</span>
                      <span className="block truncate text-caption text-studio-muted">{listingMeta(row)}</span>
                    </span>
                    {canEdit ? (
                    <>
                    <IconBtn label={`Move ${listingLabel(row)} up`} disabled={busy} onClick={() => onMove(index, -1)}>
                      <ArrowUp className="h-3.5 w-3.5" />
                    </IconBtn>
                    <IconBtn
                      label={`Move ${listingLabel(row)} down`}
                      disabled={busy || index === pins.length - 1}
                      onClick={() => onMove(index, 1)}
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </IconBtn>
                    <StudioButton variant="ghost" size="xs" disabled={busy} onClick={() => onRemove(row)}>
                      Unpin
                    </StudioButton>
                    </>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </Card>

      {canEdit ? (
      <Card>
        <CardHeader
          title="Add a listing"
          description={
            submitted ? `Results for “${submitted}”.` : "Search active MLS® inventory, then pin a listing to the rail."
          }
        />
        <form onSubmit={onSearch} role="search" className="mt-4 flex flex-col gap-2 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-studio-subtle"
              aria-hidden
            />
            <input
              type="search"
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              placeholder={config.searchPlaceholder}
              aria-label="Search listings"
              className="h-10 w-full rounded-lg border border-studio-input bg-white pl-9 pr-3 text-small text-studio-ink outline-none placeholder:text-studio-subtle focus:border-studio-ink-soft"
            />
          </div>
          <div className="flex gap-2">
            <StudioButton type="submit" size="md" loading={searching} disabled={busy}>
              Search
            </StudioButton>
            {submitted ? (
              <StudioButton variant="ghost" size="md" disabled={searching} onClick={onClear}>
                Clear
              </StudioButton>
            ) : null}
          </div>
        </form>

        {!submitted ? (
          <EmptyNote>Enter an address, city, or MLS® number to find a listing.</EmptyNote>
        ) : results.length === 0 && !searching ? (
          <EmptyNote>Nothing matched “{submitted}”. Try a shorter address or MLS® number.</EmptyNote>
        ) : (
          <ul
            aria-busy={searching || undefined}
            className={cn(
              "mt-4 divide-y divide-studio-line-soft overflow-hidden rounded-[10px] border border-studio-line transition-opacity",
              searching && "opacity-60",
            )}
          >
            {results.map((row) => {
              const pinned = isPinned(row);
              return (
                <li key={row.listing_key} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
                  <span
                    className="hidden h-12 w-12 shrink-0 place-items-center rounded-lg bg-studio-soft text-studio-subtle sm:grid"
                    aria-hidden
                  >
                    <Home className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-small font-semibold text-studio-ink">{listingLabel(row)}</span>
                    <span className="block text-caption text-studio-muted sm:truncate">{listingMeta(row)}</span>
                  </span>
                  <StudioButton
                    variant={pinned ? "secondary" : "primary"}
                    size="sm"
                    disabled={busy || pinned}
                    loading={busyKey === row.listing_key}
                    onClick={() => onAdd(row)}
                    className="shrink-0 self-start sm:self-auto"
                  >
                    <Pin className="h-3.5 w-3.5" aria-hidden />
                    {pinned ? "Pinned" : "Pin to rail"}
                  </StudioButton>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      ) : null}
    </div>
  );
}

function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <p className="mt-4 rounded-[10px] border border-dashed border-studio-input bg-studio-soft px-4 py-6 text-center text-small text-studio-muted">
      {children}
    </p>
  );
}

function PinCard({
  row,
  position,
  busy,
  children,
}: {
  row: BoardListing;
  position: number;
  busy: boolean;
  children: ReactNode;
}) {
  const price = priceText(row);
  return (
    <article
      className={cn(
        "flex h-full flex-col overflow-hidden rounded-[10px] border border-studio-line bg-white",
        busy && "opacity-60",
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-studio-line-soft bg-studio-soft px-3 py-2">
        <span className="flex items-center gap-1 rounded-md bg-studio-accent px-1.5 py-0.5 text-[0.6875rem] font-bold text-studio-ink">
          <Pin className="h-3 w-3" aria-hidden />
          {position}
        </span>
        {row.standard_status ? (
          <StatusBadge tone="neutral" dot={false}>
            {row.standard_status}
          </StatusBadge>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col p-3">
        {price ? <p className="text-[1.0625rem] font-[650] tabular-nums tracking-[-0.02em] text-studio-ink">{price}</p> : null}
        <h3 className={cn("line-clamp-2 text-small font-semibold text-studio-ink", Boolean(price) && "mt-0.5")}>
          {listingLabel(row)}
        </h3>
        <p className="mt-1 line-clamp-2 text-caption text-studio-muted">
          {[row.city || null, `MLS® ${mlsNumber(row)}`].filter(Boolean).join(" · ")}
        </p>
        <div className="mt-auto flex items-center gap-1 pt-3">{children}</div>
      </div>
    </article>
  );
}

function IconBtn({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-studio-line text-studio-muted transition-colors hover:bg-studio-hover hover:text-studio-ink disabled:pointer-events-none disabled:opacity-35"
    >
      {children}
    </button>
  );
}
