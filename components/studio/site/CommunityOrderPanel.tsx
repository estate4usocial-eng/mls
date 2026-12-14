"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Plus, Search, X } from "lucide-react";
import { useState } from "react";
import { StudioButton } from "@/components/studio/StudioButton";
import { StudioSelect } from "@/components/studio/StudioSelect";
import { Banner, Card, CardHeader, NumberBadge, StatusBadge } from "@/components/studio/ui";
import { getSiteCommunityStats } from "@/lib/api/market";
import { CITY_ORDER_MAX, orderCommunities, readCityOrder, TRENDING_COMMUNITIES_MIN } from "@/lib/home/communityOrder";
import { formatNumber } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";

/**
 * Studio control for the homepage Trending communities rail: pick which
 * cities lead and in what order. Saved as `content.cityOrder`; the slots left
 * over still fill with the most active cities, so an empty list keeps the
 * rail fully automatic. The choices are the 86 communities on the
 * Communities page (`SITE_COMMUNITIES`), the same list the rail draws from.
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
  const [search, setSearch] = useState("");
  // Same live figures the homepage rail uses: the 86 site communities.
  const stats = useQuery({
    queryKey: ["studio", "site-community-stats"],
    queryFn: () => getSiteCommunityStats(),
    staleTime: 5 * 60_000,
  });
  const rows = stats.data ?? [];
  const term = search.trim().toLowerCase();
  const countOf = new Map(rows.map((row) => [row.city.toLowerCase(), row.activeCount]));
  const chosen = new Set(order.map((city) => city.toLowerCase()));
  const available = [...rows]
    .filter((row) => !chosen.has(row.city.toLowerCase()) && (!term || row.city.toLowerCase().includes(term)))
    .sort((a, b) => b.activeCount - a.activeCount);
  const full = order.length >= CITY_ORDER_MAX;
  const shown = Math.max(TRENDING_COMMUNITIES_MIN, order.length);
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
        description={`Choose from the ${rows.length ? formatNumber(rows.length) : "86"} communities on the Communities page. Communities you add here come first on the homepage, in this order. The row shows at least ${TRENDING_COMMUNITIES_MIN} tiles (now ${shown}); any slots left fill automatically with the busiest communities.`}
      />

      {error ? (
        <div className="mt-4">
          <Banner tone="critical">{error}</Banner>
        </div>
      ) : null}

      <div className="mt-5">
        {order.length === 0 ? (
          <p className="rounded-[10px] border border-dashed border-studio-input bg-studio-soft px-4 py-5 text-center text-small text-studio-muted">
            Automatic: the {TRENDING_COMMUNITIES_MIN} most active communities, busiest first. Add one below to put it first.
          </p>
        ) : (
          <ol className="divide-y divide-studio-line-soft overflow-hidden rounded-[10px] border border-studio-line">
            {order.map((city, index) => {
              const count = countOf.get(city.toLowerCase());
              const outside = stats.isSuccess && count === undefined;
              const missing = outside || count === 0;
              return (
                <li key={city} className="flex items-center gap-3 bg-white px-3 py-2.5">
                  <NumberBadge value={index + 1} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-small font-semibold text-studio-ink">{city}</span>
                    <span className={cn("block text-caption", missing ? "text-studio-warning" : "text-studio-muted")}>
                      {outside
                        ? "Not one of the 86 communities. Skipped on the homepage; remove it."
                        : missing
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

      <div role="search" className="relative mt-4 flex items-center">
        <Search className="pointer-events-none absolute left-3 h-4 w-4 text-studio-subtle" aria-hidden />
        <input
          type="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setAdding("");
          }}
          placeholder="Search communities…"
          aria-label="Search communities to add"
          autoComplete="off"
          className="h-10 w-full rounded-lg border border-studio-input bg-white pl-9 pr-3 text-small text-studio-ink outline-none placeholder:text-studio-subtle focus:border-studio-ink-soft"
        />
      </div>

      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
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
                  ? `${CITY_ORDER_MAX} communities chosen (the most allowed)`
                  : available.length === 0
                    ? "No communities match"
                    : `Choose a community to add (${formatNumber(available.length)})`}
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
