"use client";

import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  StudioAlert,
  StudioEmpty,
  StudioPage,
  StudioPanel,
  studioSearch,
  studioSearchButton,
  studioTable,
  studioTableWrap,
  studioTd,
  studioTh,
  studioTr,
} from "@/components/studio/chrome";
import { useStudioFeedback } from "@/components/studio/StudioPolarisProvider";
import { FeaturedBoardSkeleton } from "@/components/studio/StudioSkeletons";
import { Button } from "@/components/ui/Button";
import { useUserKeys } from "@/components/providers/AuthProvider";
import { fetchJson } from "@/lib/queries/fetcher";
import { useFeaturedListings, type FeaturedBody } from "@/lib/queries/siteStudio";
import { formatPrice, toNumber } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";

type ListingPin = FeaturedBody["pins"][number];

function sortPins(pins: ListingPin[]) {
  return [...pins].sort((a, b) => {
    const ao = a.featured_order ?? Number.POSITIVE_INFINITY;
    const bo = b.featured_order ?? Number.POSITIVE_INFINITY;
    if (ao !== bo) return ao - bo;
    return (a.address || a.listing_key).localeCompare(b.address || b.listing_key);
  });
}

function listingLabel(listing: ListingPin) {
  return listing.address || listing.listing_key;
}

function listingMeta(listing: ListingPin) {
  const parts = [
    listing.city || null,
    formatPrice(toNumber(listing.list_price)),
    listing.standard_status || null,
    listing.listing_key ? `MLS® ${listing.listing_key}` : null,
  ].filter((part) => part && part !== "—");
  return parts.join(" · ");
}

export function FeaturedManager({ initial }: { initial: FeaturedBody }) {
  const feedback = useStudioFeedback();
  const keys = useUserKeys();
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const list = useFeaturedListings(initial, submitted);
  const pins = useMemo(() => sortPins(list.data?.pins ?? []), [list.data?.pins]);
  const results = list.data?.results ?? [];
  const searching = list.isFetching && list.isPlaceholderData;
  const [error, setError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const busy = busyKey !== null;

  function search(event: FormEvent) {
    event.preventDefault();
    setSubmitted(query.trim());
  }

  async function refresh() {
    if (keys) await queryClient.invalidateQueries({ queryKey: keys.featuredAll });
  }

  async function updatePin(listing: ListingPin, featured: boolean, order: number | null) {
    setBusyKey(listing.listing_key);
    setError(null);
    try {
      await fetchJson(`/api/studio/featured`, {
        method: "PATCH",
        body: {
          listing_key: listing.listing_key,
          is_featured: featured,
          featured_order: order,
          featured_until: null,
        },
        fallback: "Could not update that listing.",
      });
      await refresh();
      feedback.toast(featured ? "Added to homepage rail." : "Updated.");
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Could not update that listing.";
      setError(message);
      feedback.toast(message, { error: true });
    } finally {
      setBusyKey(null);
    }
  }

  async function addToRail(listing: ListingPin) {
    await updatePin(listing, true, pins.length + 1);
  }

  async function removeFromRail(listing: ListingPin) {
    const accepted = await feedback.confirm({
      title: "Remove from rail?",
      message: `Remove “${listingLabel(listing)}” from the homepage featured rail?`,
      destructive: true,
      confirmLabel: "Remove",
    });
    if (!accepted) return;

    setBusyKey(listing.listing_key);
    setError(null);
    try {
      await fetchJson(`/api/studio/featured`, {
        method: "PATCH",
        body: {
          listing_key: listing.listing_key,
          is_featured: false,
          featured_order: null,
          featured_until: null,
        },
        fallback: "Could not update that listing.",
      });
      const remaining = pins.filter((pin) => pin.listing_key !== listing.listing_key);
      await Promise.all(
        remaining.map((pin, index) =>
          fetchJson(`/api/studio/featured`, {
            method: "PATCH",
            body: {
              listing_key: pin.listing_key,
              is_featured: true,
              featured_order: index + 1,
              featured_until: null,
            },
            fallback: "Could not update that listing.",
          }),
        ),
      );
      await refresh();
      feedback.toast("Removed from homepage rail.");
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Could not update that listing.";
      setError(message);
      feedback.toast(message, { error: true });
    } finally {
      setBusyKey(null);
    }
  }

  async function move(index: number, direction: -1 | 1) {
    const next = index + direction;
    if (next < 0 || next >= pins.length) return;
    const reordered = [...pins];
    const [item] = reordered.splice(index, 1);
    reordered.splice(next, 0, item);
    setBusyKey(item.listing_key);
    setError(null);
    try {
      await Promise.all(
        reordered.map((pin, order) =>
          fetchJson(`/api/studio/featured`, {
            method: "PATCH",
            body: {
              listing_key: pin.listing_key,
              is_featured: true,
              featured_order: order + 1,
              featured_until: null,
            },
            fallback: "Could not update that listing.",
          }),
        ),
      );
      await refresh();
      feedback.toast("Rail order updated.");
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Could not update that listing.";
      setError(message);
      feedback.toast(message, { error: true });
    } finally {
      setBusyKey(null);
    }
  }

  if (list.isPending && !list.data) return <FeaturedBoardSkeleton />;

  const pinnedKeys = new Set(pins.map((pin) => pin.listing_key));

  return (
    <StudioPage
      title="Featured homes"
      description="Pinned MLS® listings lead the homepage rail. Position 1 shows first."
      filters={
        <form onSubmit={search} className="flex w-full flex-wrap items-center gap-2">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Address, city, or MLS® number"
            aria-label="Search listings"
            className={cn(studioSearch, "sm:w-72")}
          />
          <button type="submit" className={studioSearchButton} disabled={busy || searching}>
            {searching ? "Searching…" : "Search"}
          </button>
          {submitted ? (
            <button
              type="button"
              className="inline-flex h-8 items-center rounded-full px-2.5 text-caption font-medium text-[#6d7175] hover:bg-[#f6f6f7]"
              onClick={() => {
                setQuery("");
                setSubmitted("");
              }}
            >
              Clear search
            </button>
          ) : null}
          <span className="ml-auto rounded-full bg-navy-tint px-2.5 py-1 text-caption font-medium text-navy">
            {pins.length} pinned
          </span>
        </form>
      }
    >
      {(error || list.isError) && (
        <StudioAlert>
          {error || (list.error instanceof Error ? list.error.message : "Could not search listings.")}
        </StudioAlert>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <StudioPanel
          title="Find a listing"
          description="Search active MLS® inventory, then add it to the rail."
        >
          {!submitted ? (
            <div className="rounded-lg border border-dashed border-[#c9cccf] bg-[#fafbfb] px-4 py-8 text-center">
              <p className="text-small font-medium text-[#202223]">Start with a search</p>
              <p className="mt-1 text-caption text-[#6d7175]">
                Use an address fragment, city, or full MLS® number.
              </p>
            </div>
          ) : results.length === 0 && !searching ? (
            <StudioEmpty title="No matches">
              No active listings matched “{submitted}”. Try a shorter address or the MLS® number.
            </StudioEmpty>
          ) : (
            <div className={studioTableWrap}>
              <table className={cn(studioTable, "min-w-[28rem]")}>
                <thead>
                  <tr>
                    <th scope="col" className={studioTh}>
                      Listing
                    </th>
                    <th scope="col" className={studioTh}>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((listing) => {
                    const onRail = pinnedKeys.has(listing.listing_key) || listing.is_featured;
                    const isBusy = busyKey === listing.listing_key;
                    return (
                      <tr key={listing.listing_key} className={studioTr}>
                        <td className={studioTd}>
                          <span className="studio-cell-title">{listingLabel(listing)}</span>
                          <span className="studio-cell-meta">{listingMeta(listing)}</span>
                        </td>
                        <td className={studioTd}>
                          <div className="flex justify-end">
                            <Button
                              type="button"
                              variant={onRail ? "secondary" : "primary"}
                              size="sm"
                              disabled={busy || onRail}
                              loading={isBusy}
                              onClick={() => void addToRail(listing)}
                            >
                              {onRail ? "On rail" : "Add"}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </StudioPanel>

        <StudioPanel
          title="Homepage rail"
          description="Drag order with up/down. Position 1 appears first on the site."
        >
          {pins.length === 0 ? (
            <StudioEmpty title="Nothing pinned yet">
              Search on the left and choose Add. Until then, the homepage fills this section automatically.
            </StudioEmpty>
          ) : (
            <div className={studioTableWrap}>
              <table className={cn(studioTable, "min-w-[28rem]")}>
                <thead>
                  <tr>
                    <th scope="col" className={studioTh}>
                      #
                    </th>
                    <th scope="col" className={studioTh}>
                      Listing
                    </th>
                    <th scope="col" className={studioTh}>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pins.map((listing, index) => {
                    const isBusy = busyKey === listing.listing_key;
                    return (
                      <tr key={listing.listing_key} className={cn(studioTr, isBusy && "opacity-70")}>
                        <td className={cn(studioTd, "w-12 tabular-nums text-[#6d7175]")}>{index + 1}</td>
                        <td className={studioTd}>
                          <span className="studio-cell-title">{listingLabel(listing)}</span>
                          <span className="studio-cell-meta">{listingMeta(listing)}</span>
                        </td>
                        <td className={studioTd}>
                          <div className="flex justify-end gap-1">
                            <IconAction
                              label={`Move ${listingLabel(listing)} up`}
                              onClick={() => void move(index, -1)}
                              disabled={busy || index === 0}
                            >
                              ↑
                            </IconAction>
                            <IconAction
                              label={`Move ${listingLabel(listing)} down`}
                              onClick={() => void move(index, 1)}
                              disabled={busy || index === pins.length - 1}
                            >
                              ↓
                            </IconAction>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={busy}
                              loading={isBusy}
                              onClick={() => void removeFromRail(listing)}
                            >
                              Remove
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </StudioPanel>
      </div>
    </StudioPage>
  );
}

function IconAction({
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
      className="flex h-9 w-9 items-center justify-center rounded-md border border-[#c9cccf] text-[#6d7175] transition-colors hover:border-navy hover:text-navy disabled:opacity-40"
    >
      {children}
    </button>
  );
}
