"use client";

import { useState, type ReactNode } from "react";
import { ArrowDownRight, ArrowUpDown, ArrowUpRight, Check, Lock, Sparkles } from "lucide-react";
import { PendingLink } from "@/components/navigation/PendingNavigation";
import { useAuth } from "@/components/providers/AuthProvider";
import type { Balance, Insight } from "@/lib/market/insights";
import { SNLR_BUYERS, SNLR_SELLERS } from "@/lib/market/insights";
import { cn } from "@/lib/utils/cn";
import { EMPTY, formatNumber, formatPriceCompact } from "@/lib/utils/format";

/* -------------------------------------------------------------------------- */
/* Layout                                                                      */
/* -------------------------------------------------------------------------- */

export function MarketSection({
  id,
  eyebrow,
  title,
  description,
  aside,
  children,
}: {
  id: string;
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-44 lg:scroll-mt-48">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          {eyebrow ? (
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-gold-deep">{eyebrow}</p>
          ) : null}
          <h2 id={`${id}-title`} className="mt-1 text-[22px] font-semibold tracking-[-0.01em] text-ink sm:text-[24px]">
            {title}
          </h2>
          {description ? <p className="mt-1 max-w-2xl text-[13px] text-ink-muted">{description}</p> : null}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn("min-w-0 rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6", className)}>{children}</div>
  );
}

export function PanelTitle({ title, description, aside }: { title: string; description?: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 className="text-[16px] font-semibold text-ink">{title}</h3>
        {description ? <p className="mt-0.5 text-[13px] text-ink-muted">{description}</p> : null}
      </div>
      {aside}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Headline tiles                                                              */
/* -------------------------------------------------------------------------- */

export type PulseTileProps = {
  label: string;
  value: string | null;
  /** Small line under the value: change or context. */
  detail?: string | null;
  tone?: "up" | "down" | "neutral";
  locked?: boolean;
  loading?: boolean;
};

export function PulseTiles({ tiles }: { tiles: PulseTileProps[] }) {
  const { openAuth } = useAuth();
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-white/10 ring-1 ring-white/10 lg:grid-cols-4">
      {tiles.map((tile) => (
        <div key={tile.label} className="flex min-h-[7.25rem] flex-col justify-between bg-ink/60 p-4 sm:p-5">
          <dt className="text-[12px] font-medium text-white/55">{tile.label}</dt>
          {tile.loading ? (
            <dd className="mt-3 space-y-2" aria-label="Loading">
              <span className="block h-7 w-24 animate-pulse rounded-md bg-white/10" />
              <span className="block h-3 w-32 animate-pulse rounded bg-white/10" />
            </dd>
          ) : tile.locked ? (
            <dd className="mt-3">
              <span className="block select-none text-[26px] font-semibold leading-none tracking-[0.2em] text-white/25" aria-hidden>
                •••••
              </span>
              <button
                type="button"
                onClick={() => openAuth("login")}
                className="mt-2 inline-flex items-center gap-1 text-[12px] font-semibold text-gold hover:underline"
              >
                <Lock className="size-3" aria-hidden />
                Sign in to see
              </button>
            </dd>
          ) : (
            <dd className="mt-3">
              <span className="block text-[26px] font-semibold leading-none tracking-[-0.02em] text-white tabular-nums sm:text-[30px]">
                {tile.value ?? EMPTY}
              </span>
              {tile.detail ? (
                <span
                  className={cn(
                    "mt-2 inline-flex items-center gap-1 text-[12px] font-medium",
                    tile.tone === "up" ? "text-emerald-300" : tile.tone === "down" ? "text-rose-300" : "text-white/55",
                  )}
                >
                  {tile.tone === "up" ? <ArrowUpRight className="size-3.5" aria-hidden /> : null}
                  {tile.tone === "down" ? <ArrowDownRight className="size-3.5" aria-hidden /> : null}
                  {tile.detail}
                </span>
              ) : null}
            </dd>
          )}
        </div>
      ))}
    </dl>
  );
}

/* -------------------------------------------------------------------------- */
/* Plain-language summary                                                      */
/* -------------------------------------------------------------------------- */

export function InsightPanel({
  place,
  insights,
  loading,
  locked,
}: {
  place: string;
  insights: Insight[];
  loading: boolean;
  locked: boolean;
}) {
  const { openAuth } = useAuth();
  return (
    <Panel className="h-full">
      <div className="mb-4 flex items-center gap-2">
        <span className="grid size-8 place-items-center rounded-full bg-gold-soft text-gold-deep">
          <Sparkles className="size-4" aria-hidden />
        </span>
        <h3 className="text-[16px] font-semibold text-ink">{place} at a glance</h3>
      </div>
      {loading && insights.length === 0 ? (
        <div className="space-y-3" aria-label="Loading summary">
          {[0, 1, 2].map((row) => (
            <span key={row} className="block h-4 animate-pulse rounded bg-surface-alt" style={{ width: `${92 - row * 14}%` }} />
          ))}
        </div>
      ) : insights.length === 0 ? (
        <p className="text-small text-ink-muted">There isn&apos;t enough recent data to summarise this market yet.</p>
      ) : (
        <ul className="space-y-3">
          {insights.map((insight) => (
            <li key={insight.text} className="flex gap-3 text-[14px] leading-relaxed text-ink-soft">
              <span
                aria-hidden
                className={cn(
                  "mt-2 size-1.5 shrink-0 rounded-full",
                  insight.tone === "up" ? "bg-emerald-600" : insight.tone === "down" ? "bg-rose-600" : "bg-gold",
                )}
              />
              {insight.text}
            </li>
          ))}
        </ul>
      )}
      {locked ? (
        <p className="mt-5 border-t border-line pt-4 text-[13px] text-ink-muted">
          <button type="button" onClick={() => openAuth("signup")} className="font-semibold text-navy hover:underline">
            Create a free account
          </button>{" "}
          to add sold prices, days on market and whether it&apos;s a buyer&apos;s or seller&apos;s market.
        </p>
      ) : null}
    </Panel>
  );
}

/* -------------------------------------------------------------------------- */
/* Buyer / seller balance                                                      */
/* -------------------------------------------------------------------------- */

const BALANCE_LABEL: Record<Balance["kind"], string> = {
  buyers: "Buyer's market",
  balanced: "Balanced market",
  sellers: "Seller's market",
};

const BALANCE_BLURB: Record<Balance["kind"], string> = {
  buyers: "More homes are coming up than are selling, so buyers have choice and room to negotiate.",
  balanced: "Homes are selling at a steady pace against new supply. Neither side has the upper hand.",
  sellers: "Homes are selling almost as fast as they're listed, so well-priced homes move quickly.",
};

export function BalanceGauge({
  balance,
  monthLabel,
  locked,
  loading,
}: {
  balance: Balance | null;
  monthLabel: string | null;
  locked: boolean;
  loading: boolean;
}) {
  const { openAuth } = useAuth();
  const position = balance ? Math.min(Math.max(balance.snlr, 0), 1) * 100 : 50;

  return (
    <Panel className="h-full">
      <PanelTitle
        title="Market balance"
        description="Sales compared with new listings: the measure the board uses to call a buyer's or seller's market."
      />
      {loading && !balance ? (
        <span className="block h-24 animate-pulse rounded-xl bg-surface-alt" aria-label="Loading balance" />
      ) : locked || !balance ? (
        <div className="relative">
          <GaugeBar position={50} muted />
          <div className="mt-4 rounded-xl bg-surface-alt px-4 py-3 text-[13px] text-ink-muted">
            {locked ? (
              <>
                <button type="button" onClick={() => openAuth("login")} className="font-semibold text-navy hover:underline">
                  Sign in
                </button>{" "}
                to see whether this is a buyer&apos;s or seller&apos;s market.
              </>
            ) : (
              "Not enough matching months of sales and new listings to read the balance."
            )}
          </div>
        </div>
      ) : (
        <>
          <p className="text-[22px] font-semibold text-ink">{BALANCE_LABEL[balance.kind]}</p>
          <p className="mt-1 text-[13px] text-ink-muted">{BALANCE_BLURB[balance.kind]}</p>
          <div className="mt-5">
            <GaugeBar position={position} />
          </div>
          <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-line pt-4 text-center">
            <GaugeStat label={`Sold${monthLabel ? ` · ${monthLabel}` : ""}`} value={formatNumber(balance.sold)} />
            <GaugeStat label="New listings" value={formatNumber(balance.newListings)} />
            <GaugeStat
              label="Months of supply"
              value={balance.monthsOfInventory != null ? balance.monthsOfInventory.toFixed(1) : EMPTY}
            />
          </dl>
        </>
      )}
    </Panel>
  );
}

function GaugeBar({ position, muted = false }: { position: number; muted?: boolean }) {
  return (
    <div aria-hidden={muted}>
      <div className={cn("relative h-3 overflow-visible rounded-full", muted && "opacity-40")}>
        <div className="absolute inset-0 flex overflow-hidden rounded-full">
          <span className="bg-sky-300" style={{ width: `${SNLR_BUYERS * 100}%` }} />
          <span className="bg-stone-300" style={{ width: `${(SNLR_SELLERS - SNLR_BUYERS) * 100}%` }} />
          <span className="flex-1 bg-amber-400" />
        </div>
        {!muted ? (
          <span
            className="absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-ink shadow-md transition-[left] duration-500"
            style={{ left: `${position}%` }}
          />
        ) : null}
      </div>
      <div className="mt-2 flex justify-between text-[11px] font-medium text-ink-muted">
        <span>Buyer&apos;s</span>
        <span>Balanced</span>
        <span>Seller&apos;s</span>
      </div>
    </div>
  );
}

function GaugeStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dd className="text-[18px] font-semibold tabular-nums text-ink">{value}</dd>
      <dt className="mt-0.5 text-[11px] text-ink-muted">{label}</dt>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* One sign-in prompt for sold data                                            */
/* -------------------------------------------------------------------------- */

export function SoldGate({ place }: { place: string }) {
  const { openAuth } = useAuth();
  const perks = [
    "Median sold price, month by month",
    "Days on market and sale-to-list ratio",
    "Buyer's or seller's market reading",
    "Sales by community",
  ];
  return (
    <div className="relative overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
      <svg
        aria-hidden
        viewBox="0 0 600 220"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full opacity-60 blur-[3px]"
      >
        <defs>
          <linearGradient id="gate-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-navy)" stopOpacity="0.16" />
            <stop offset="100%" stopColor="var(--color-navy)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M0 160 C 80 140, 120 150, 180 120 S 300 90, 360 110 S 480 60, 600 70 L600 220 L0 220 Z" fill="url(#gate-fill)" />
        <path d="M0 160 C 80 140, 120 150, 180 120 S 300 90, 360 110 S 480 60, 600 70" fill="none" stroke="var(--color-navy)" strokeOpacity="0.35" strokeWidth="3" />
      </svg>
      <div className="relative grid gap-6 bg-gradient-to-r from-surface via-surface/95 to-surface/70 p-6 sm:p-8 md:grid-cols-[1.2fr_1fr] md:items-center">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-gold-soft px-2.5 py-1 text-[11px] font-semibold text-gold-deep">
            <Lock className="size-3" aria-hidden />
            Free with an account
          </span>
          <h3 className="mt-3 text-[20px] font-semibold tracking-[-0.01em] text-ink sm:text-[22px]">
            See what homes in {place} actually sold for
          </h3>
          <p className="mt-1.5 text-[13px] text-ink-muted">
            Board rules let us show sold prices to signed-in members only. It takes a few seconds.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openAuth("signup")}
              className="rounded-control bg-ink px-5 py-2.5 text-small font-semibold text-white transition hover:bg-ink/85"
            >
              Create free account
            </button>
            <button
              type="button"
              onClick={() => openAuth("login")}
              className="rounded-control border border-line bg-surface px-5 py-2.5 text-small font-semibold text-ink transition hover:bg-surface-alt"
            >
              Sign in
            </button>
          </div>
        </div>
        <ul className="space-y-2.5">
          {perks.map((perk) => (
            <li key={perk} className="flex items-center gap-2.5 text-[13px] font-medium text-ink-soft">
              <span className="grid size-5 shrink-0 place-items-center rounded-full bg-navy text-white">
                <Check className="size-3" aria-hidden />
              </span>
              {perk}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Property mix                                                                */
/* -------------------------------------------------------------------------- */

const MIX_COLORS = ["#1b2e4b", "#c9a96a", "#5b8fb9", "#8a6d3b", "#9db6cf", "#3f6e5a", "#c9c6bf"];

export function PropertyMix({ rows, loading }: { rows: Array<{ name: string; count: number }>; loading: boolean }) {
  const [active, setActive] = useState<string | null>(null);
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  if (loading && total === 0) {
    return <span className="block h-40 animate-pulse rounded-xl bg-surface-alt" aria-label="Loading home types" />;
  }
  if (total === 0) {
    return <p className="text-small text-ink-muted">No homes for sale match this area right now.</p>;
  }
  const slices = rows.map((row, index) => ({
    ...row,
    pct: (row.count / total) * 100,
    color: row.name.startsWith("Other") ? MIX_COLORS[6]! : MIX_COLORS[index % 6]!,
  }));
  const top = [...slices].sort((a, b) => b.count - a.count)[0];

  return (
    <div onMouseLeave={() => setActive(null)}>
      <p className="text-[13px] text-ink-muted">
        <span className="font-semibold text-ink">{formatNumber(total)}</span> homes for sale.{" "}
        {top ? (
          <>
            Most are <span className="font-semibold text-ink">{top.name.toLowerCase()}s</span> ({Math.round(top.pct)}%).
          </>
        ) : null}
      </p>
      <div className="mt-4 flex h-4 overflow-hidden rounded-full bg-surface-alt" role="img" aria-label="Homes for sale by type">
        {slices
          .filter((slice) => slice.count > 0)
          .map((slice) => (
            <span
              key={slice.name}
              title={`${slice.name}: ${formatNumber(slice.count)} (${Math.round(slice.pct)}%)`}
              onMouseEnter={() => setActive(slice.name)}
              className="h-full transition-opacity first:rounded-l-full last:rounded-r-full"
              style={{ width: `${slice.pct}%`, background: slice.color, opacity: active && active !== slice.name ? 0.35 : 1 }}
            />
          ))}
      </div>
      <ul className="mt-5 grid gap-x-8 gap-y-2.5 sm:grid-cols-2">
        {slices.map((slice) => (
          <li
            key={slice.name}
            onMouseEnter={() => setActive(slice.name)}
            className="flex items-center gap-3 text-small transition-opacity"
            style={{ opacity: active && active !== slice.name ? 0.45 : 1 }}
          >
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: slice.color }} />
            <span className="min-w-0 flex-1 truncate font-medium text-ink">{slice.name}</span>
            <span className="tabular-nums text-ink-muted">{formatNumber(slice.count)}</span>
            <span className="w-10 text-right font-semibold tabular-nums text-ink">{Math.round(slice.pct)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Compare GTA cities                                                          */
/* -------------------------------------------------------------------------- */

export type CompareCity = {
  city: string;
  href: string;
  activeCount: number;
  medianPrice: number | null;
  priceKind: "sold" | "list";
  sold90d: number | null;
};

type SortKey = "price" | "forSale" | "pace";

export function CityCompare({
  cities,
  selected,
  loading,
}: {
  cities: CompareCity[];
  selected: string;
  loading: boolean;
}) {
  const showPace = cities.some((row) => row.sold90d !== null);
  const [sort, setSort] = useState<SortKey>("price");
  const priceKind = cities.some((row) => row.priceKind === "sold") ? "sold" : "list";
  const paceOf = (row: CompareCity) =>
    row.sold90d !== null && row.activeCount > 0 ? row.sold90d / 3 / row.activeCount : null;

  const sorted = [...cities].sort((a, b) => {
    const value = (row: CompareCity) =>
      sort === "price" ? (row.medianPrice ?? -1) : sort === "forSale" ? row.activeCount : (paceOf(row) ?? -1);
    return value(b) - value(a);
  });
  const maxPrice = Math.max(...cities.map((row) => row.medianPrice ?? 0), 1);

  if (loading && cities.every((row) => row.medianPrice === null)) {
    return <span className="block h-80 animate-pulse rounded-2xl bg-surface-alt" aria-label="Loading cities" />;
  }

  const header = (key: SortKey, label: string, className?: string) => (
    <th scope="col" className={cn("px-3 py-2.5 font-medium", className)} aria-sort={sort === key ? "descending" : "none"}>
      <button
        type="button"
        onClick={() => setSort(key)}
        className={cn("inline-flex items-center gap-1 hover:text-ink", sort === key && "text-ink")}
      >
        {label}
        <ArrowUpDown className="size-3" aria-hidden />
      </button>
    </th>
  );

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[36rem] border-collapse text-small">
          <caption className="sr-only">GTA cities compared</caption>
          <thead className="bg-surface-alt text-left text-[12px] text-ink-muted">
            <tr>
              <th scope="col" className="w-10 px-3 py-2.5 font-medium">
                #
              </th>
              <th scope="col" className="px-3 py-2.5 font-medium">
                City
              </th>
              {header("price", priceKind === "sold" ? "Median sold · 90 days" : "Median asking")}
              {header("forSale", "For sale", "text-right")}
              {showPace ? header("pace", "Sales pace", "text-right") : null}
            </tr>
          </thead>
          <tbody>
            {sorted.map((row, index) => {
              const isSelected = row.city === selected;
              const pace = paceOf(row);
              return (
                <tr key={row.city} className={cn("border-t border-line", isSelected ? "bg-gold-soft/60" : "hover:bg-surface-alt/60")}>
                  <td className="px-3 py-3 tabular-nums text-ink-subtle">{index + 1}</td>
                  <td className="px-3 py-3">
                    <PendingLink href={row.href} scroll={false} className="font-semibold text-ink hover:underline">
                      {row.city}
                    </PendingLink>
                    {isSelected ? (
                      <span className="ml-2 rounded-full bg-ink px-2 py-0.5 text-[10px] font-semibold text-white">Viewing</span>
                    ) : null}
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-3">
                      <span className="w-16 shrink-0 font-semibold tabular-nums text-ink">
                        {row.medianPrice ? formatPriceCompact(row.medianPrice) : EMPTY}
                      </span>
                      <span className="hidden h-1.5 flex-1 overflow-hidden rounded-full bg-surface-alt sm:block">
                        <span
                          className="block h-full rounded-full bg-navy"
                          style={{ width: `${((row.medianPrice ?? 0) / maxPrice) * 100}%` }}
                        />
                      </span>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums text-ink-soft">{formatNumber(row.activeCount)}</td>
                  {showPace ? (
                    <td className="px-3 py-3 text-right tabular-nums text-ink-soft">
                      {pace === null ? EMPTY : `${Math.round(pace * 100)}% / mo`}
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="border-t border-line px-4 py-3 text-[12px] text-ink-muted">
        {priceKind === "sold"
          ? "Median sold price over the last 90 days. Sales pace is homes sold per month as a share of homes for sale now: higher means a faster market."
          : "Median asking price of homes for sale on this site now. Sign in for sold prices and sales pace."}
      </p>
    </div>
  );
}
