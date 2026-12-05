"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { useState } from "react";
import { StudioButton } from "@/components/studio/StudioButton";
import { StudioSelect } from "@/components/studio/StudioSelect";
import { Banner, Card, CardHeader, NumberBadge, StatusBadge } from "@/components/studio/ui";
import { getBulkCatalogStats } from "@/lib/api/market";
import { orderCommunities, readCityOrder, TRENDING_COMMUNITIES_MAX } from "@/lib/home/communityOrder";
import { formatNumber } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";

/**
 * Studio control for the homepage Trending communities rail: pick which
 * cities lead and in what order. Saved as `content.cityOrder`; the slots left
 * over still fill with the most active cities, so an empty list keeps the
 * rail fully automatic.
 */
export function CommunityOrderPanel({
  content,
  error,
  onChange,
}: {
  content: Record<string, unknown>;
  error?: string;
  onChange: (cityOrder: string[]) => void;
}) {
  const order = readCityOrder(content);
  const [adding, setAdding] = useState("");
  // Same live GTA figures the homepage rail uses.
  const stats = useQuery({
    queryKey: ["studio", "community-order", "gta-stats"],
    queryFn: () => getBulkCatalogStats({ gta: true, includeSold: false }),
    staleTime: 5 * 60_000,
  });
  const rows = (stats.data ?? []).filter((row) => row.city && row.activeCount > 0);
  const countOf = new Map(rows.map((row) => [row.city.toLowerCase(), row.activeCount]));
  const chosen = new Set(order.map((city) => city.toLowerCase()));
  const available = [...rows]
    .filter((row) => !chosen.has(row.city.toLowerCase()))
    .sort((a, b) => b.activeCount - a.activeCount);
  const full = order.length >= TRENDING_COMMUNITIES_MAX;
  const preview = stats.data ? orderCommunities(stats.data, order) : [];
  const autoFill = preview.slice(order.length).filter((row) => !chosen.has(row.city.toLowerCase()));

  function move(index: number, direction: -1 | 1) {
    const next = [...order];
    const [city] = next.splice(index, 1);
    next.splice(index + direction, 0, city);
    onChange(next);
  }

  function add() {
    if (!adding || full) return;
    onChange([...order, adding]);
    setAdding("");
  }

  return (
    <Card>
      <CardHeader
        title="Community order"
        headingLevel={3}
        description={`The homepage shows ${TRENDING_COMMUNITIES_MAX} city tiles. Cities you add here come first, in this order. Any slots left fill automatically with the cities that have the most active listings.`}
      />

      {error ? (
        <div className="mt-4">
          <Banner tone="critical">{error}</Banner>
        </div>
      ) : null}

      <div className="mt-5">
        {order.length === 0 ? (
          <p className="rounded-[10px] border border-dashed border-studio-input bg-studio-soft px-4 py-5 text-center text-small text-studio-muted">
            Automatic: the {TRENDING_COMMUNITIES_MAX} most active cities, busiest first. Add a city below to put it first.
          </p>
        ) : (
          <ol className="divide-y divide-studio-line-soft overflow-hidden rounded-[10px] border border-studio-line">
            {order.map((city, index) => {
              const count = countOf.get(city.toLowerCase());
              const missing = stats.isSuccess && count === undefined;
              return (
                <li key={city} className="flex items-center gap-3 bg-white px-3 py-2.5">
                  <NumberBadge value={index + 1} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-small font-semibold text-studio-ink">{city}</span>
                    <span className={cn("block text-caption", missing ? "text-studio-warning" : "text-studio-muted")}>
                      {missing
                        ? "No active listings right now. Skipped on the homepage until it has some."
                        : count !== undefined
                          ? `${formatNumber(count)} active listings`
                          : " "}
                    </span>
                  </span>
                  <OrderButton label={`Move ${city} up`} disabled={index === 0} onClick={() => move(index, -1)}>
                    <ArrowUp className="h-3.5 w-3.5" />
                  </OrderButton>
                  <OrderButton label={`Move ${city} down`} disabled={index === order.length - 1} onClick={() => move(index, 1)}>
                    <ArrowDown className="h-3.5 w-3.5" />
                  </OrderButton>
                  <OrderButton label={`Remove ${city}`} onClick={() => onChange(order.filter((_, i) => i !== index))}>
                    <X className="h-3.5 w-3.5" />
                  </OrderButton>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <StudioSelect
          aria-label="Community to add"
          className="flex-1"
          value={adding}
          disabled={full || stats.isPending}
          onChange={(event) => setAdding(event.target.value)}
        >
          <option value="">
            {stats.isPending
              ? "Loading communities…"
              : stats.isError
                ? "Could not load communities"
                : full
                  ? `All ${TRENDING_COMMUNITIES_MAX} slots are chosen`
                  : "Choose a community to add"}
          </option>
          {available.map((row) => (
            <option key={row.city} value={row.city}>
              {row.city} · {formatNumber(row.activeCount)} listings
            </option>
          ))}
        </StudioSelect>
        <div className="flex gap-2">
          <StudioButton size="md" variant="secondary" disabled={!adding || full} onClick={add}>
            <Plus className="h-3.5 w-3.5" aria-hidden />
            Add
          </StudioButton>
          {order.length ? (
            <StudioButton size="md" variant="ghost" onClick={() => onChange([])}>
              Reset to automatic
            </StudioButton>
          ) : null}
        </div>
      </div>

      {order.length > 0 && autoFill.length > 0 ? (
        <div className="mt-4 border-t border-studio-line pt-3">
          <p className="text-caption font-semibold uppercase tracking-[0.1em] text-studio-muted">Then filled automatically</p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {autoFill.map((row) => (
              <li key={row.city}>
                <StatusBadge tone="neutral" dot={false}>
                  {row.city}
                </StatusBadge>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Card>
  );
}

function OrderButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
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
