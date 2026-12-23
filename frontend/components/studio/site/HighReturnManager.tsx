"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { FeaturedBoardSkeleton } from "@/components/studio/StudioSkeletons";
import { useUserKeys } from "@/components/providers/AuthProvider";
import { fetchJson } from "@/lib/queries/fetcher";
import { useHighReturnListings, type HighReturnBody } from "@/lib/queries/siteStudio";
import { RailTabs } from "@/components/studio/pins/RailTabs";
import { ListingPinBoard, listingLabel } from "@/components/studio/managers/ListingPinBoard";

type ListingPin = HighReturnBody["pins"][number];

function sortPins(pins: ListingPin[]) {
  return [...pins].sort((a, b) => {
    const ao = a.high_return_order ?? Number.POSITIVE_INFINITY;
    const bo = b.high_return_order ?? Number.POSITIVE_INFINITY;
    if (ao !== bo) return ao - bo;
    return (a.address || a.listing_key).localeCompare(b.address || b.listing_key);
  });
}

export function HighReturnManager({ initial }: { initial: HighReturnBody }) {
  const feedback = useStudioFeedback();
  const keys = useUserKeys();
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const list = useHighReturnListings(initial, submitted);
  const pins = useMemo(() => sortPins(list.data?.pins ?? []), [list.data?.pins]);
  const results = list.data?.results ?? [];
  const searching = list.isFetching && list.isPlaceholderData;
  const [error, setError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  function search(event: FormEvent) {
    event.preventDefault();
    setSubmitted(query.trim());
  }

  async function refresh() {
    if (keys) await queryClient.invalidateQueries({ queryKey: keys.highReturnAll });
  }

  async function updatePin(listing: ListingPin, pinned: boolean, order: number | null) {
    setBusyKey(listing.listing_key);
    setError(null);
    try {
      await fetchJson(`/api/studio/high-return`, {
        method: "PATCH",
        body: {
          listing_key: listing.listing_key,
          is_high_return: pinned,
          high_return_order: order,
          high_return_until: null,
        },
        fallback: "Could not update that listing.",
      });
      await refresh();
      feedback.toast(pinned ? "Added to high-return rail." : "Updated.");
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
      title: "Remove from high-return rail?",
      message: `Remove “${listingLabel(listing)}” from the high-return rail?`,
      destructive: true,
      confirmLabel: "Remove",
    });
    if (!accepted) return;

    setBusyKey(listing.listing_key);
    setError(null);
    try {
      await fetchJson(`/api/studio/high-return`, {
        method: "PATCH",
        body: {
          listing_key: listing.listing_key,
          is_high_return: false,
          high_return_order: null,
          high_return_until: null,
        },
        fallback: "Could not update that listing.",
      });
      const remaining = pins.filter((pin) => pin.listing_key !== listing.listing_key);
      await Promise.all(
        remaining.map((pin, index) =>
          fetchJson(`/api/studio/high-return`, {
            method: "PATCH",
            body: {
              listing_key: pin.listing_key,
              is_high_return: true,
              high_return_order: index + 1,
              high_return_until: null,
            },
            fallback: "Could not update that listing.",
          }),
        ),
      );
      await refresh();
      feedback.toast("Removed from high-return rail.");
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
          fetchJson(`/api/studio/high-return`, {
            method: "PATCH",
            body: {
              listing_key: pin.listing_key,
              is_high_return: true,
              high_return_order: order + 1,
              high_return_until: null,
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

  if (list.isPending && !list.data) {
    return (
      <div className="space-y-4">
        <RailTabs active="high-return" />
        <FeaturedBoardSkeleton />
      </div>
    );
  }

  const pinnedKeys = new Set(pins.map((pin) => pin.listing_key));

  return (
    <ListingPinBoard
      rail="high-return"
      title="High return homes"
      description="Pinned MLS® listings lead the homepage High return rail, in position order. Empty slots fill automatically from the yield feed."
      pins={pins}
      results={results}
      isPinned={(listing) => pinnedKeys.has(listing.listing_key) || listing.is_high_return}
      query={query}
      onQueryChange={setQuery}
      submitted={submitted}
      onSearch={search}
      onClear={() => {
        setQuery("");
        setSubmitted("");
      }}
      searching={searching}
      busyKey={busyKey}
      error={error || (list.isError ? (list.error instanceof Error ? list.error.message : "Could not search listings.") : null)}
      onAdd={(listing) => void addToRail(listing)}
      onRemove={(listing) => void removeFromRail(listing)}
      onMove={(index, direction) => void move(index, direction)}
    />
  );
}
