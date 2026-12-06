"use client";

import { useState } from "react";
import { niceMax, type ActivityRow } from "@/lib/market/activity";
import { smoothLinePath } from "@/lib/utils/chartPath";
import { formatMonthLabel, formatNumber } from "@/lib/utils/format";

/** "Sep 2024" → "Sep '24", for crowded chart axes. */
function axisMonth(value: string): string {
  const label = formatMonthLabel(value);
  const [month, year] = label.split(" ");
  if (!month || !year || year.length < 2) return label;
  return `${month} '${year.slice(-2)}`;
}

// Distinct hues: navy and navy-soft read as one colour in the pie.
const MIX_COLORS = [
  "var(--color-navy)",
  "var(--color-gold)",
  "#5b8fb9",
  "#8a6d3b",
  "#9db6cf",
  "#3f6e5a",
];

type Tip = { x: number; y: number; lines: string[] };

function ChartTooltip({ tip, width }: { tip: Tip | null; width: number }) {
  if (!tip) return null;
  const boxW = Math.max(...tip.lines.map((line) => line.length)) * 7.2 + 20;
  const boxH = tip.lines.length * 16 + 14;
  const x = Math.min(Math.max(8, tip.x - boxW / 2), width - boxW - 8);
  const y = Math.max(8, tip.y - boxH - 12);
  return (
    <g pointerEvents="none">
      <rect x={x} y={y} width={boxW} height={boxH} rx={6} fill="#151515" opacity="0.92" />
      {tip.lines.map((line, index) => (
        <text key={`${index}-${line}`} x={x + 10} y={y + 18 + index * 16} fontSize="11" fill="#ffffff">
          {line}
        </text>
      ))}
    </g>
  );
}

/**
 * Closed sales (bars) and new listings (line) per month, on one shared axis:
 * both are monthly counts of the same market, so they compare directly.
 * A series that is locked or unavailable is left out rather than drawn as
 * zeros, and the note under the chart says why.
 */
export function SalesListingsChart({
  rows,
  note,
}: {
  rows: ActivityRow[];
  /** Shown under the legend, e.g. why sold bars are missing. */
  note?: string | null;
}) {
  const [tip, setTip] = useState<Tip | null>(null);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const hasSold = rows.some((row) => row.sold !== null);
  const hasNew = rows.some((row) => row.newListings !== null);
  const points = rows.filter((row) => (row.sold ?? 0) > 0 || (row.newListings ?? 0) > 0);
  if (points.length < 2 || (!hasSold && !hasNew)) {
    return (
      <div className="rounded-control bg-surface-alt px-4 py-8 text-center text-small text-ink-muted">
        <p>Not enough months of sales or new listings to chart.</p>
        {note ? <p className="mt-1 text-[12px] text-ink-subtle">{note}</p> : null}
      </div>
    );
  }

  const width = 640;
  const height = 220;
  const inset = { top: 14, right: 12, bottom: 36, left: 46 };
  const labelEvery = Math.max(1, Math.ceil(points.length / 8));
  const plotW = width - inset.left - inset.right;
  const plotH = height - inset.top - inset.bottom;
  const max = niceMax(Math.max(...points.flatMap((row) => [row.sold ?? 0, row.newListings ?? 0]), 1));
  const group = plotW / points.length;
  const bar = Math.min(18, group * 0.42);
  const xAt = (i: number) => inset.left + group * i + group / 2;
  const yAt = (value: number) => inset.top + plotH - (value / max) * plotH;

  const SOLD = "var(--color-navy)";
  const NEW = "var(--color-gold)";
  const newPath = hasNew
    ? smoothLinePath(points.map((row, i) => ({ x: xAt(i), y: yAt(row.newListings ?? 0) })))
    : "";

  return (
    <figure>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full"
        role="img"
        aria-label={[hasSold ? "Closed sales" : null, hasNew ? "new listings" : null]
          .filter(Boolean)
          .join(" and ") + " by month"}
        onMouseLeave={() => {
          setTip(null);
          setActiveIndex(null);
        }}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((tick) => (
          <g key={tick}>
            <line
              x1={inset.left}
              x2={width - inset.right}
              y1={yAt(max * tick)}
              y2={yAt(max * tick)}
              stroke="var(--color-line)"
              strokeDasharray={tick === 0 ? undefined : "3 3"}
            />
            <text
              x={inset.left - 8}
              y={yAt(max * tick) + 3}
              textAnchor="end"
              className="fill-[var(--color-ink-subtle)] text-[10px]"
            >
              {formatNumber(Math.round(max * tick))}
            </text>
          </g>
        ))}

        {hasSold
          ? points.map((row, i) => (
              <rect
                key={`sold-${row.month}`}
                x={xAt(i) - bar / 2}
                y={yAt(row.sold ?? 0)}
                width={bar}
                height={Math.max(((row.sold ?? 0) / max) * plotH, (row.sold ?? 0) > 0 ? 2 : 0)}
                rx="2"
                fill={SOLD}
                opacity={activeIndex === null || activeIndex === i ? 0.9 : 0.35}
              />
            ))
          : null}

        {newPath ? (
          <path d={newPath} fill="none" stroke={NEW} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        ) : null}

        {points.map((row, i) => {
          const cx = xAt(i);
          const top = Math.max(row.sold ?? 0, row.newListings ?? 0, 1);
          return (
            <g
              key={row.month}
              className="cursor-pointer"
              onMouseEnter={() => {
                setActiveIndex(i);
                setTip({
                  x: cx,
                  y: yAt(top),
                  lines: [
                    formatMonthLabel(row.month),
                    ...(row.sold !== null ? [`Sold ${formatNumber(row.sold)}`] : []),
                    ...(row.newListings !== null ? [`New listings ${formatNumber(row.newListings)}`] : []),
                  ],
                });
              }}
            >
              <rect x={cx - group / 2} y={inset.top} width={group} height={plotH} fill="transparent" />
              {hasNew && (activeIndex === i || i === points.length - 1) ? (
                <circle
                  cx={cx}
                  cy={yAt(row.newListings ?? 0)}
                  r={activeIndex === i ? 4.5 : 3.5}
                  fill={NEW}
                  stroke="#fff"
                  strokeWidth="1.5"
                />
              ) : null}
              {i % labelEvery === 0 || i === points.length - 1 ? (
                <text x={cx} y={height - 10} textAnchor="middle" className="fill-[var(--color-ink-subtle)] text-[10px]">
                  {axisMonth(row.month)}
                </text>
              ) : null}
            </g>
          );
        })}
        <ChartTooltip tip={tip} width={width} />
      </svg>
      <figcaption className="mt-3 space-y-1.5 text-[12px] text-ink-muted">
        <span className="flex flex-wrap gap-4">
          {hasSold ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-navy" /> Sold
            </span>
          ) : null}
          {hasNew ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4 rounded-full bg-gold" /> New listings
            </span>
          ) : null}
        </span>
        {note ? <span className="block text-ink-subtle">{note}</span> : null}
        <table className="sr-only">
          <caption>Closed sales and new listings by month</caption>
          <thead>
            <tr>
              <th>Month</th>
              {hasSold ? <th>Sold</th> : null}
              {hasNew ? <th>New listings</th> : null}
            </tr>
          </thead>
          <tbody>
            {points.map((row) => (
              <tr key={row.month}>
                <th>{formatMonthLabel(row.month)}</th>
                {hasSold ? <td>{row.sold === null ? "" : formatNumber(row.sold)}</td> : null}
                {hasNew ? <td>{row.newListings === null ? "" : formatNumber(row.newListings)}</td> : null}
              </tr>
            ))}
          </tbody>
        </table>
      </figcaption>
    </figure>
  );
}

/** Average days on market, the gold line beside the sales bars. */
export function DaysOnMarketChart({
  rows,
}: {
  rows: Array<{ month: string; days: number }>;
}) {
  const [tip, setTip] = useState<Tip | null>(null);
  const [active, setActive] = useState<number | null>(null);

  if (rows.length < 2) {
    return (
      <p className="rounded-control bg-surface-alt px-4 py-8 text-center text-small text-ink-muted">
        Not enough months to chart days on market.
      </p>
    );
  }

  const width = 640;
  const height = 200;
  const inset = { top: 16, right: 12, bottom: 28, left: 32 };
  const plotW = width - inset.left - inset.right;
  const plotH = height - inset.top - inset.bottom;
  const values = rows.map((row) => row.days);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = (max - min) * 0.2 || 2;
  const lo = Math.max(0, min - pad);
  const hi = max + pad;
  const x = (i: number) => inset.left + (i / (rows.length - 1)) * plotW;
  const y = (value: number) => inset.top + plotH - ((value - lo) / (hi - lo)) * plotH;
  const line = smoothLinePath(rows.map((row, i) => ({ x: x(i), y: y(row.days) })));

  return (
    <figure>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full"
        role="img"
        aria-label="Average days on market"
        onMouseLeave={() => {
          setTip(null);
          setActive(null);
        }}
      >
        {[0, 0.5, 1].map((tick) => {
          const value = lo + (hi - lo) * tick;
          return (
            <g key={tick}>
              <line
                x1={inset.left}
                x2={width - inset.right}
                y1={y(value)}
                y2={y(value)}
                stroke="var(--color-line)"
                strokeDasharray="3 3"
              />
              <text x={inset.left - 6} y={y(value) + 3} textAnchor="end" className="fill-[var(--color-ink-subtle)] text-[10px]">
                {Math.round(value)}
              </text>
            </g>
          );
        })}
        <path d={line} fill="none" stroke="var(--color-gold)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {rows.map((row, i) => {
          const cx = x(i);
          const cy = y(row.days);
          return (
            <g key={row.month}>
              <circle
                cx={cx}
                cy={cy}
                r={14}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => {
                  setActive(i);
                  setTip({
                    x: cx,
                    y: cy,
                    lines: [formatMonthLabel(row.month), `${Math.round(row.days)} days on market`],
                  });
                }}
              />
              <circle cx={cx} cy={cy} r={active === i ? 5 : 4} fill="var(--color-gold)" />
            </g>
          );
        })}
        {rows.map((row, i) =>
          i % Math.ceil(rows.length / 6) === 0 || i === rows.length - 1 ? (
            <text key={`l-${row.month}`} x={x(i)} y={height - 8} textAnchor="middle" className="fill-[var(--color-ink-subtle)] text-[10px]">
              {axisMonth(row.month)}
            </text>
          ) : null,
        )}
        <ChartTooltip tip={tip} width={width} />
      </svg>
      <table className="sr-only">
        <caption>Average days on market by month</caption>
        <thead>
          <tr>
            <th>Month</th>
            <th>Days</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.month}>
              <th>{formatMonthLabel(row.month)}</th>
              <td>{Math.round(row.days)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

function piePaths(counts: number[]): string[] {
  const total = counts.reduce((sum, count) => sum + count, 0) || 1;
  const cx = 110;
  const cy = 110;
  const radius = 90;
  let angle = -Math.PI / 2;
  return counts.map((count) => {
    const sweep = (count / total) * Math.PI * 2;
    const start = angle;
    angle += sweep;
    const large = sweep > Math.PI ? 1 : 0;
    const x1 = cx + radius * Math.cos(start);
    const y1 = cy + radius * Math.sin(start);
    const x2 = cx + radius * Math.cos(angle);
    const y2 = cy + radius * Math.sin(angle);
    if (count >= total) {
      return `M ${cx} ${cy - radius} A ${radius} ${radius} 0 1 1 ${cx - 0.01} ${cy - radius} Z`;
    }
    return `M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${large} 1 ${x2} ${y2} Z`;
  });
}

/**
 * Property type distribution pie — Detached / Semi-detached / Freehold townhouse /
 * Condo townhouse / Condo apartment / Multi-family / Other homes. Legend always lists every type; the
 * pie only draws slices with count > 0.
 */
export function PropertyTypeDistribution({ rows }: { rows: Array<{ name: string; count: number }> }) {
  const [active, setActive] = useState<number | null>(null);
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  if (total === 0) {
    return (
      <p className="rounded-control bg-surface-alt px-4 py-8 text-center text-small text-ink-muted">
        No active listings match this area yet.
      </p>
    );
  }

  const colorFor = (name: string, index: number) =>
    name === "Other" || name === "Other homes" ? "#c9c6bf" : MIX_COLORS[index % MIX_COLORS.length];

  const legend = rows.map((item, index) => ({
    ...item,
    pct: (item.count / total) * 100,
    color: colorFor(item.name, index),
  }));
  const pieSlices = legend.filter((slice) => slice.count > 0);
  const paths = piePaths(pieSlices.map((slice) => slice.count));
  const tip = active !== null ? legend[active] : null;

  return (
    <div className="flex flex-col items-center gap-8 sm:flex-row" onMouseLeave={() => setActive(null)}>
      <div className="relative shrink-0">
        <svg
          viewBox="0 0 220 220"
          className="h-[220px] w-[220px]"
          role="img"
          aria-label="Property type distribution"
        >
          {paths.map((path, index) => {
            const slice = pieSlices[index];
            const legendIndex = legend.findIndex((row) => row.name === slice?.name);
            return (
              <path
                key={slice?.name ?? index}
                d={path}
                fill={slice?.color}
                opacity={active === null || active === legendIndex ? 1 : 0.45}
                className="cursor-pointer transition-opacity"
                onMouseEnter={() => setActive(legendIndex)}
              >
                <title>
                  {`${slice?.name}: ${formatNumber(slice?.count ?? 0)} (${Math.round(slice?.pct ?? 0)}%)`}
                </title>
              </path>
            );
          })}
        </svg>
        {tip && tip.count > 0 ? (
          <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 w-max -translate-x-1/2 -translate-y-1/2 rounded-md bg-ink px-2.5 py-1.5 text-[11px] text-white shadow-pop">
            <p className="font-medium">{tip.name}</p>
            <p className="text-white/80">
              {formatNumber(tip.count)} · {Math.round(tip.pct)}%
            </p>
          </div>
        ) : null}
      </div>
      <div className="w-full flex-1 space-y-4">
        <p className="text-[13px] text-ink-muted">
          {formatNumber(total)} active home{total === 1 ? "" : "s"} for sale by type
        </p>
        <ul className="space-y-3" aria-label="Property type shares">
          {legend.map((slice, index) => (
            <li
              key={slice.name}
              className="flex cursor-pointer items-center justify-between gap-4 text-small transition-opacity"
              style={{ opacity: active === null || active === index ? 1 : 0.45 }}
              onMouseEnter={() => setActive(index)}
            >
              <span className="flex min-w-0 items-center gap-2 font-medium text-ink">
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: slice.color }} />
                <span className="truncate">{slice.name}</span>
              </span>
              <span className="shrink-0 tabular-nums text-ink-muted">
                <span className="font-semibold text-ink">{Math.round(slice.pct)}%</span>
                <span className="mx-1.5 text-ink-subtle">·</span>
                {formatNumber(slice.count)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** @deprecated Prefer PropertyTypeDistribution — kept for older imports. */
export const TypeMix = PropertyTypeDistribution;
