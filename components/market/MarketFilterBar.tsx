"use client";

import type { ReactNode } from "react";
import { ChevronDown, MapPin } from "lucide-react";
import {
  usePendingNavigation,
  usePendingSearchParams,
} from "@/components/navigation/PendingNavigation";
import {
  MARKET_RANGES,
  SOLD_PROPERTY_TYPES,
  type SoldCommunity,
} from "@/lib/api/market";
import { cn } from "@/lib/utils/cn";

const TYPE_SHORT: Record<string, string> = {
  detached: "Detached",
  semi: "Semi",
  townhouse: "Freehold town",
  condo_townhouse: "Condo town",
  condo_apartment: "Condo apt",
};

const RANGE_SHORT: Record<string, string> = { "1y": "1Y", "2y": "2Y", "3y": "3Y" };

export const MARKET_SECTIONS = [
  { id: "market-overview", label: "Overview" },
  { id: "market-prices", label: "Prices" },
  { id: "market-activity", label: "Sales & listings" },
  { id: "market-homes", label: "Homes for sale" },
  { id: "market-compare", label: "Compare cities" },
] as const;

/**
 * Sticky controls for Market Trends: where (city, community), what (type
 * chips) and when (period toggle), plus jump links on wide screens.
 * Each control navigates through PendingNavigation; the shown values follow
 * the pending URL so a choice flips at once, before the data arrives.
 */
export function MarketFilterBar({
  city,
  cities,
  community,
  type,
  rangeKey,
  communities,
  hrefFor,
  showCommunities = true,
}: {
  city: string;
  cities: string[];
  community: string | null;
  type: string | null;
  rangeKey: string;
  communities: SoldCommunity[];
  /** Prebuilt URLs keyed as city:<name>, community:<name|"">, type:<key|"">, range:<key>. */
  hrefFor: Record<string, string>;
  /** Whether the Communities jump link has a section to go to. */
  showCommunities?: boolean;
}) {
  const { navigate, target } = usePendingNavigation();
  const pending = usePendingSearchParams();
  const cityOptions = cities.length > 0 ? cities : [city];

  const shownCity = target
    ? (cityOptions.find((option) => option.toLowerCase() === pending.get("city")?.toLowerCase()) ?? city)
    : city;
  const shownCommunity = target ? pending.get("community") : community;
  const shownType = target
    ? (SOLD_PROPERTY_TYPES.find((option) => option.key === pending.get("type"))?.key ?? null)
    : type;
  const shownRange = target
    ? (MARKET_RANGES.find((option) => option.key === (pending.get("range") ?? MARKET_RANGES[0].key))?.key ??
      MARKET_RANGES[0].key)
    : rangeKey;

  function go(key: string) {
    const href = hrefFor[key];
    if (!href) return;
    navigate(href, { scroll: false });
    // Bring the overview back into view when the change was made further down.
    const overview = document.getElementById("market-overview");
    if (overview && overview.getBoundingClientRect().top < 0) {
      overview.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  const sections = [
    ...MARKET_SECTIONS,
    ...(showCommunities ? [{ id: "market-communities", label: "Communities" }] : []),
  ];

  return (
    <section
      aria-label="Choose the market"
      className="sticky top-[72px] z-20 -mx-4 border-b border-line bg-surface/95 px-4 py-2.5 backdrop-blur supports-[backdrop-filter]:bg-surface/85 sm:mx-0 sm:rounded-2xl sm:border sm:px-4 sm:py-3 sm:shadow-card lg:top-20"
    >
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:gap-4">
        <div className="grid grid-cols-2 gap-2 lg:w-[26rem] lg:shrink-0">
          <PickerSelect
            label="City"
            icon={<MapPin className="size-3.5" aria-hidden />}
            value={shownCity}
            onChange={(value) => go(`city:${value}`)}
          >
            {cityOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </PickerSelect>
          <PickerSelect
            label="Community"
            value={shownCommunity ?? ""}
            onChange={(value) => go(`community:${value}`)}
            disabled={communities.length === 0}
            title={communities.length === 0 ? "Communities load with sold data (sign in)" : undefined}
          >
            <option value="">All communities</option>
            {communities.map((option) => (
              <option key={option.name} value={option.name}>
                {option.name}
              </option>
            ))}
          </PickerSelect>
        </div>

        <div className="flex min-w-0 flex-1 items-center gap-2">
          <div
            role="radiogroup"
            aria-label="Property type"
            className="-my-1 flex min-w-0 flex-1 gap-1.5 overflow-x-auto py-1 pr-6 [mask-image:linear-gradient(to_right,black_calc(100%-2rem),transparent)] [scrollbar-width:none] lg:pr-0 lg:[mask-image:none] [&::-webkit-scrollbar]:hidden"
          >
            <Chip active={!shownType} onClick={() => go("type:")}>
              All homes
            </Chip>
            {SOLD_PROPERTY_TYPES.map((option) => (
              <Chip
                key={option.key}
                active={shownType === option.key}
                onClick={() => go(`type:${option.key}`)}
                title={option.label}
              >
                {TYPE_SHORT[option.key] ?? option.label}
              </Chip>
            ))}
          </div>
          <div
            role="radiogroup"
            aria-label="Period"
            className="flex shrink-0 rounded-full bg-surface-alt p-0.5 ring-1 ring-line"
          >
            {MARKET_RANGES.map((option) => {
              const active = shownRange === option.key;
              return (
                <button
                  key={option.key}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-label={option.label}
                  onClick={() => go(`range:${option.key}`)}
                  className={cn(
                    "h-8 rounded-full px-3 text-[12px] font-semibold tabular-nums transition-colors",
                    active ? "bg-ink text-white shadow-sm" : "text-ink-muted hover:text-ink",
                  )}
                >
                  {RANGE_SHORT[option.key] ?? option.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <nav aria-label="Sections" className="mt-2.5 hidden gap-1 border-t border-line pt-2 lg:flex">
        {sections.map((section) => (
          <a
            key={section.id}
            href={`#${section.id}`}
            className="rounded-full px-3 py-1 text-[12px] font-medium text-ink-muted transition-colors hover:bg-surface-alt hover:text-ink"
          >
            {section.label}
          </a>
        ))}
      </nav>
    </section>
  );
}

function Chip({
  active,
  onClick,
  title,
  children,
}: {
  active: boolean;
  onClick: () => void;
  title?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      title={title}
      onClick={onClick}
      className={cn(
        "h-8 shrink-0 whitespace-nowrap rounded-full border px-3.5 text-[12px] font-medium transition-colors",
        active
          ? "border-ink bg-ink text-white"
          : "border-line bg-surface text-ink-soft hover:border-ink/40 hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

function PickerSelect({
  label,
  icon,
  value,
  onChange,
  disabled,
  title,
  children,
}: {
  label: string;
  icon?: ReactNode;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  title?: string;
  children: ReactNode;
}) {
  return (
    <label
      title={title}
      className={cn(
        "relative flex h-11 min-w-0 flex-col justify-center rounded-xl border border-line bg-surface pl-3 pr-8 transition-colors focus-within:border-ink hover:border-ink/40",
        disabled && "opacity-60",
      )}
    >
      <span className="flex items-center gap-1 text-[10px] font-semibold uppercase leading-none tracking-[0.12em] text-ink-subtle">
        {icon}
        {label}
      </span>
      <select
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        aria-label={label}
        className="mt-0.5 w-full min-w-0 cursor-pointer appearance-none truncate bg-transparent text-[14px] font-semibold leading-tight text-ink outline-none disabled:cursor-not-allowed"
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden />
    </label>
  );
}
