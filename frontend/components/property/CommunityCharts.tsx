"use client";

import { useId, useState } from "react";
import { smoothAreaPath, smoothLinePath } from "@/lib/utils/chartPath";
import { formatPrice } from "@/lib/utils/format";

const TYPE_COLORS = ["#1e3a5f", "#c7a45a", "#6f7682", "#151515", "#d6d3cd", "#8aa0b8"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MEDIAN_COLOR = "#1b2e4b";
const AVERAGE_COLOR = "#c7a45a";

type Tip = { x: number; y: number; lines: string[] };

function ChartTooltip({ tip, width }: { tip: Tip | null; width: number }) {
  if (!tip) return null;
  const boxW = Math.max(...tip.lines.map((line) => line.length)) * 7.2 + 24;
  const boxH = tip.lines.length * 17 + 16;
  const x = Math.min(Math.max(8, tip.x - boxW / 2), width - boxW - 8);
  const y = Math.max(8, tip.y - boxH - 14);
  return (
    <g pointerEvents="none">
      <rect x={x} y={y} width={boxW} height={boxH} rx={8} fill="#151515" opacity="0.94" />
      {tip.lines.map((line, index) => (
        <text
          key={`${index}-${line}`}
          x={x + 12}
          y={y + 20 + index * 17}
          fontSize="11"
          fill={index === 0 ? "#ffffff" : "rgba(255,255,255,0.82)"}
          fontWeight={index === 0 ? 600 : 400}
        >
          {line}
        </text>
      ))}
    </g>
  );
}

function monthLabel(iso: string): string {
  const [year, month] = iso.split("-");
  const index = Number(month) - 1;
  if (!year || index < 0 || index > 11) return iso;
  return `${MONTHS[index]} '${year.slice(2)}`;
}

function compactMoney(value: number): string {
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
  return `$${Math.round(value / 1000)}K`;
}

export function TrendChart({
  points,
  city,
  title = "Community Median Price",
  note,
}: {
  points: Array<{ month: string; median: number; mean: number | null }>;
  city: string | null;
  title?: string;
  /** One line under the title, e.g. where the figures come from. */
  note?: string;
}) {
  const gradId = useId().replace(/:/g, "");
  const [tip, setTip] = useState<Tip | null>(null);
  const [active, setActive] = useState<number | null>(null);
  const width = 560;
  const height = 220;
  const left = 52;
  const right = 12;
  const top = 16;
  const bottom = 32;
  const innerW = width - left - right;
  const innerH = height - top - bottom;
  const baseY = top + innerH;
  const values = points.flatMap((point) =>
    point.mean !== null ? [point.median, point.mean] : [point.median],
  );
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || max * 0.08 || 1;
  const lo = Math.max(0, min - span * 0.2);
  const hi = max + span * 0.15;
  const yOf = (value: number) => top + innerH - ((value - lo) / (hi - lo)) * innerH;
  const xOf = (index: number) =>
    left + (points.length <= 1 ? innerW / 2 : (index / (points.length - 1)) * innerW);

  const medianCoords = points.map((point, index) => ({
    x: xOf(index),
    y: yOf(point.median),
  }));
  const meanCoords = points
    .map((point, index) =>
      point.mean === null ? null : { x: xOf(index), y: yOf(point.mean) },
    )
    .filter((point): point is { x: number; y: number } => point !== null);
  const medianLine = smoothLinePath(medianCoords);
  const medianArea = smoothAreaPath(medianCoords, baseY);
  const meanLine = smoothLinePath(meanCoords);
  const ticks = [0, 1, 2, 3, 4].map((step) => lo + ((hi - lo) * step) / 4);
  const labelEvery = Math.max(1, Math.ceil(points.length / 6));

  return (
    <div className="rounded-2xl border border-line p-4 sm:p-5">
      <h3 className="mb-1 text-[15px] font-semibold text-ink">
        {title}{city ? ` — ${city}` : ""}
      </h3>
      {note ? <p className="mb-2 text-[12px] text-ink-muted">{note}</p> : null}
      <div className="mb-3 flex flex-wrap gap-4 text-[12px] text-ink-muted">
        <span className="inline-flex items-center gap-1.5">
          <span
            className="inline-block h-0.5 w-5 rounded-full"
            style={{ background: MEDIAN_COLOR }}
          />{" "}
          Median
        </span>
        {meanCoords.length > 0 ? (
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-0.5 w-5 rounded-full border-t-2 border-dashed"
              style={{ borderColor: AVERAGE_COLOR }}
            />{" "}
            Average
          </span>
        ) : null}
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-56 w-full"
        role="img"
        aria-label={meanCoords.length > 0 ? "Median and average asking price" : "Median asking price"}
        onMouseLeave={() => {
          setTip(null);
          setActive(null);
        }}
      >
        <defs>
          <linearGradient id={`community-price-fill-${gradId}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={MEDIAN_COLOR} stopOpacity="0.22" />
            <stop offset="55%" stopColor={MEDIAN_COLOR} stopOpacity="0.06" />
            <stop offset="100%" stopColor={MEDIAN_COLOR} stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={left}
              x2={width - right}
              y1={yOf(tick)}
              y2={yOf(tick)}
              stroke="#ececec"
              strokeDasharray="4 4"
            />
            <text x={left - 8} y={yOf(tick) + 3} textAnchor="end" fontSize="11" fill="#9fa3aa">
              {compactMoney(tick)}
            </text>
          </g>
        ))}
        <path d={medianArea} fill={`url(#community-price-fill-${gradId})`} />
        <path
          d={medianLine}
          fill="none"
          stroke={MEDIAN_COLOR}
          strokeWidth="2.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {meanLine ? (
          <path
            d={meanLine}
            fill="none"
            stroke={AVERAGE_COLOR}
            strokeWidth="2"
            strokeDasharray="5 4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}
        {active !== null ? (
          <line
            x1={xOf(active)}
            x2={xOf(active)}
            y1={top}
            y2={baseY}
            stroke="#151515"
            strokeOpacity="0.12"
            strokeWidth="1"
          />
        ) : null}
        {points.map((point, index) =>
          index % labelEvery === 0 || index === points.length - 1 ? (
            <text
              key={point.month}
              x={xOf(index)}
              y={height - 8}
              textAnchor="middle"
              fontSize="11"
              fill="#9fa3aa"
            >
              {monthLabel(point.month)}
            </text>
          ) : null,
        )}
        {points.map((point, index) => {
          const x = xOf(index);
          const y = yOf(point.median);
          const showDot = active === index || index === points.length - 1;
          return (
            <g key={`point-${point.month}`}>
              <rect
                x={x - (points.length <= 1 ? 20 : innerW / (points.length - 1) / 2)}
                y={top}
                width={points.length <= 1 ? 40 : innerW / (points.length - 1)}
                height={innerH}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => {
                  setActive(index);
                  setTip({
                    x,
                    y,
                    lines: [
                      monthLabel(point.month),
                      `Median  ${formatPrice(point.median)}`,
                      point.mean !== null
                        ? `Average  ${formatPrice(point.mean)}`
                        : "Average  —",
                    ],
                  });
                }}
              />
              {showDot ? (
                <circle
                  cx={x}
                  cy={y}
                  r={active === index ? 5 : 3.5}
                  fill={MEDIAN_COLOR}
                  stroke="#ffffff"
                  strokeWidth="2"
                />
              ) : null}
            </g>
          );
        })}
        <ChartTooltip tip={tip} width={width} />
      </svg>
    </div>
  );
}

function piePaths(counts: number[]): string[] {
  const total = counts.reduce((sum, count) => sum + count, 0) || 1;
  const cx = 80;
  const cy = 80;
  const radius = 72;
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
    if (count >= total) return `M ${cx} ${cy - radius} A ${radius} ${radius} 0 1 1 ${cx - 0.01} ${cy - radius} Z`;
    return `M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${large} 1 ${x2} ${y2} Z`;
  });
}

export function TypeSplit({
  slices,
  city,
}: {
  slices: Array<{ name: string; count: number }>;
  city: string | null;
}) {
  const tipId = useId();
  const [active, setActive] = useState<number | null>(null);
  const total = slices.reduce((sum, slice) => sum + slice.count, 0) || 1;
  // Draw wedges only for types with listings; keep zeros in the legend so
  // Semi-detached and Condo apartment stay visible even when the sample is thin.
  const pieSlices = slices
    .map((slice, index) => ({ ...slice, colorIndex: index }))
    .filter((slice) => slice.count > 0);
  const pie = piePaths(pieSlices.map((slice) => slice.count));
  const tip = active !== null ? slices[active] : null;

  return (
    <div className="rounded-2xl border border-line p-4 sm:p-5">
      <h3 className="mb-1 text-[15px] font-semibold text-ink">
        Property Type Distribution{city ? ` — ${city}` : ""}
      </h3>
      <p className="mb-4 text-[12px] text-ink-muted">
        Homes for sale by type. Commercial, land and parking listings are left out.
      </p>
      <div className="flex flex-col items-center gap-6 sm:flex-row">
        <div className="relative shrink-0">
          <svg
            viewBox="0 0 160 160"
            className="h-40 w-40"
            role="img"
            aria-label="Property type split"
            onMouseLeave={() => setActive(null)}
          >
            {pie.map((slice, index) => {
              const item = pieSlices[index];
              if (!item) return null;
              return (
                <path
                  key={item.name}
                  d={slice}
                  fill={TYPE_COLORS[item.colorIndex % TYPE_COLORS.length]}
                  opacity={active === null || active === item.colorIndex ? 1 : 0.55}
                  className="cursor-pointer transition-opacity"
                  onMouseEnter={() => setActive(item.colorIndex)}
                >
                  <title>{`${item.name}: ${item.count} (${Math.round((item.count / total) * 100)}%)`}</title>
                </path>
              );
            })}
          </svg>
          {tip ? (
            <div
              id={tipId}
              className="pointer-events-none absolute left-1/2 top-1/2 z-10 w-max -translate-x-1/2 -translate-y-1/2 rounded-md bg-ink px-2.5 py-1.5 text-[11px] text-white shadow-pop"
            >
              <p className="font-medium">{tip.name}</p>
              <p className="text-white/80">
                {tip.count} · {Math.round((tip.count / total) * 100)}%
              </p>
            </div>
          ) : null}
        </div>
        <ul className="w-full flex-1 space-y-2.5">
          {slices.map((slice, index) => (
            <li
              key={slice.name}
              className="flex items-center gap-3 text-[13px]"
              onMouseEnter={() => setActive(index)}
              onMouseLeave={() => setActive(null)}
            >
              <span
                className="h-3 w-3 shrink-0 rounded-full"
                style={{ background: TYPE_COLORS[index % TYPE_COLORS.length] }}
              />
              <span className="min-w-0 flex-1 truncate text-ink">{slice.name}</span>
              <span className="tabular-nums text-ink-muted">
                <span className="font-semibold text-ink">{Math.round((slice.count / total) * 100)}%</span>
                <span className="mx-1 text-ink-subtle">·</span>
                {slice.count}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
