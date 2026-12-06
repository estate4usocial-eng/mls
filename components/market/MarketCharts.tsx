"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { SoldTrendPoint } from "@/lib/api/market";
import type { ActivityRow } from "@/lib/market/activity";
import { smoothAreaPath, smoothLinePath } from "@/lib/utils/chartPath";
import { cn } from "@/lib/utils/cn";
import { formatMonthLabel, formatNumber, formatPrice, formatPriceCompact } from "@/lib/utils/format";

/*
 * Market Trends charts. Each one is drawn at the pixel width of its box
 * (measured with ResizeObserver) instead of scaling a fixed viewBox, so text
 * stays a real 11px, nothing letterboxes, and the plot uses the whole card.
 */

const NAVY = "#1b2e4b";
const GOLD = "#c9a96a";
const GOLD_DEEP = "#a8874d";
const GRID = "#eeece8";
const AXIS = "#8b8f96";

/* ---------------------------------------------------------------- helpers */

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const update = () => setWidth(Math.round(node.getBoundingClientRect().width));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Round ticks covering [min, max]: `count` steps of 1, 2, 2.5 or 5 × 10ⁿ. */
export function niceScale(min: number, max: number, count = 4) {
  if (!(max > min)) {
    const pad = Math.abs(max) * 0.1 || 1;
    min -= pad;
    max += pad;
  }
  const raw = (max - min) / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].find((s) => s * power >= raw) ?? 10) * power;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Number(v.toFixed(6)));
  return { lo, hi, ticks };
}

/** "Sep 2024" → "Sep '24". */
function shortMonth(value: string): string {
  const [month, year] = formatMonthLabel(value).split(" ");
  return month && year ? `${month} '${year.slice(-2)}` : value;
}

/** Keep month labels inside the chart: pin ones near an edge to that edge. */
function tickAnchor(x: number, width: number, half = 24): "start" | "middle" | "end" {
  if (x - half < 0) return "start";
  if (x + half > width) return "end";
  return "middle";
}

/** Every `every`th label plus the last, dropping one that would crowd the last. */
function showTick(i: number, count: number, every: number) {
  const last = count - 1;
  return i === last || (i % every === 0 && last - i >= Math.ceil(every * 0.6));
}

function labelStep(count: number, plotWidth: number, minGap = 58) {
  return Math.max(1, Math.ceil(count / Math.max(1, Math.floor(plotWidth / minGap))));
}

type TipRow = { label: string; value: string; swatch?: string };

function Tooltip({ x, width, title, rows }: { x: number; width: number; title: string; rows: TipRow[] }) {
  const boxW = 188;
  const left = Math.min(Math.max(8, x - boxW / 2), Math.max(8, width - boxW - 8));
  return (
    <div
      role="presentation"
      className="pointer-events-none absolute top-1 z-10 rounded-xl bg-ink/95 px-3 py-2.5 text-[12px] text-white shadow-pop"
      style={{ left, width: boxW }}
    >
      <p className="mb-1.5 font-semibold">{title}</p>
      {rows.map((row) => (
        <p key={row.label} className="flex items-center justify-between gap-3 py-0.5 text-white/80">
          <span className="inline-flex items-center gap-1.5">
            {row.swatch ? <span className="size-2 rounded-full" style={{ background: row.swatch }} /> : null}
            {row.label}
          </span>
          <span className="font-semibold tabular-nums text-white">{row.value}</span>
        </p>
      ))}
    </div>
  );
}

function Legend({ items }: { items: Array<{ label: string; swatch: ReactNode }> }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-ink-muted">
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5">
          {item.swatch}
          {item.label}
        </span>
      ))}
    </div>
  );
}

const lineSwatch = (color: string) => <span className="inline-block h-[3px] w-4 rounded-full" style={{ background: color }} />;
const barSwatch = (color: string) => <span className="inline-block size-2.5 rounded-[3px]" style={{ background: color }} />;

function Headline({ value, label, change, changeLabel, goodWhenUp = true }: {
  value: string;
  label: string;
  change: number | null;
  changeLabel?: string;
  goodWhenUp?: boolean;
}) {
  const up = (change ?? 0) >= 0;
  const good = up === goodWhenUp;
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <span className="text-[26px] font-semibold tracking-[-0.02em] text-ink tabular-nums">{value}</span>
      <span className="text-[13px] text-ink-muted">{label}</span>
      {change !== null && Number.isFinite(change) ? (
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-[12px] font-semibold tabular-nums",
            Math.abs(change) < 0.05 ? "bg-surface-alt text-ink-muted" : good ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700",
          )}
        >
          {up ? "▲" : "▼"} {Math.abs(change).toFixed(1)}%{changeLabel ? ` ${changeLabel}` : ""}
        </span>
      ) : null}
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-48 place-items-center rounded-xl bg-surface-alt px-4 py-8 text-center text-small text-ink-muted">
      <div>{children}</div>
    </div>
  );
}

/* -------------------------------------------------- median sold price */

/**
 * Median sold price (line + soft area) with homes sold as a volume strip
 * along the bottom, sharing the month axis. Days on market has its own chart
 * beside the sales chart, so it is in the tooltip here rather than a second
 * scale fighting the price line.
 */
export function PriceVolumeChart({ months }: { months: SoldTrendPoint[] }) {
  const id = useId().replace(/:/g, "");
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const points = months.filter((m): m is SoldTrendPoint & { medianSoldPrice: number } => m.medianSoldPrice != null);

  if (points.length < 2) return <Empty>Not enough months of sales to chart prices yet.</Empty>;

  const first = points[0]!;
  const last = points.at(-1)!;
  const change = first.medianSoldPrice > 0 ? ((last.medianSoldPrice - first.medianSoldPrice) / first.medianSoldPrice) * 100 : null;

  const height = 300;
  const inset = { top: 16, right: 16, bottom: 30, left: 58 };
  const plotW = Math.max(0, width - inset.left - inset.right);
  const plotH = height - inset.top - inset.bottom;
  const volumeH = plotH * 0.2;
  const priceH = plotH - volumeH - 14;

  const prices = points.map((p) => p.medianSoldPrice);
  // At least ±6% of the level so small month-to-month moves aren't drawn as cliffs.
  const mid = (Math.max(...prices) + Math.min(...prices)) / 2;
  const half = Math.max((Math.max(...prices) - Math.min(...prices)) / 2, mid * 0.06);
  const scale = niceScale(mid - half * 1.15, mid + half * 1.15, 4);
  const maxUnits = Math.max(...points.map((p) => p.unitsSold), 1);

  const step = points.length > 1 ? plotW / (points.length - 1) : plotW;
  const x = (i: number) => inset.left + i * step;
  const yPrice = (v: number) => inset.top + priceH - ((v - scale.lo) / (scale.hi - scale.lo)) * priceH;
  const volumeTop = inset.top + plotH - volumeH;
  const barW = Math.max(3, Math.min(18, step * 0.5));
  const coords = points.map((p, i) => ({ x: x(i), y: yPrice(p.medianSoldPrice) }));
  const every = labelStep(points.length, plotW);
  const hovered = active !== null ? points[active] : null;

  function pick(clientX: number, rect: DOMRect) {
    const i = Math.round((clientX - rect.left - inset.left) / (step || 1));
    setActive(Math.min(points.length - 1, Math.max(0, i)));
  }

  return (
    <figure>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <Headline
          value={formatPriceCompact(last.medianSoldPrice)}
          label={`median sold · ${formatMonthLabel(last.month)}`}
          change={change}
          changeLabel={`since ${shortMonth(first.month)}`}
        />
        <Legend items={[{ label: "Median sold price", swatch: lineSwatch(NAVY) }, { label: "Homes sold", swatch: barSwatch("#c8d3e0") }]} />
      </div>
      <div ref={ref} className="relative w-full min-w-0 overflow-hidden" style={{ height }} onMouseLeave={() => setActive(null)}>
        {width > 0 ? (
          <svg
            className="absolute left-0 top-0 block"
            width={width}
            height={height}
            role="img"
            aria-label={`Median sold price from ${formatMonthLabel(first.month)} to ${formatMonthLabel(last.month)}`}
            onMouseMove={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())}
          >
            <defs>
              <linearGradient id={`pv-${id}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={NAVY} stopOpacity="0.16" />
                <stop offset="100%" stopColor={NAVY} stopOpacity="0" />
              </linearGradient>
            </defs>
            {scale.ticks.map((tick) => (
              <g key={tick}>
                <line x1={inset.left} x2={width - inset.right} y1={yPrice(tick)} y2={yPrice(tick)} stroke={GRID} />
                <text x={inset.left - 10} y={yPrice(tick) + 4} textAnchor="end" fontSize="11" fill={AXIS}>
                  {formatPriceCompact(tick)}
                </text>
              </g>
            ))}
            <text x={inset.left - 10} y={volumeTop + 10} textAnchor="end" fontSize="10" fill={AXIS}>
              Sold
            </text>
            <line x1={inset.left} x2={width - inset.right} y1={inset.top + plotH} y2={inset.top + plotH} stroke={GRID} />
            {points.map((p, i) => {
              const h = (p.unitsSold / maxUnits) * volumeH;
              return (
                <rect
                  key={`v-${p.month}`}
                  x={x(i) - barW / 2}
                  y={inset.top + plotH - h}
                  width={barW}
                  height={Math.max(h, 1)}
                  rx={2}
                  fill={active === i ? "#9fb2c8" : "#c8d3e0"}
                />
              );
            })}
            <path d={smoothAreaPath(coords, inset.top + priceH)} fill={`url(#pv-${id})`} />
            <path d={smoothLinePath(coords)} fill="none" stroke={NAVY} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
            {active !== null ? (
              <>
                <line x1={x(active)} x2={x(active)} y1={inset.top} y2={inset.top + plotH} stroke={NAVY} strokeOpacity={0.18} strokeDasharray="4 4" />
                <circle cx={x(active)} cy={yPrice(points[active]!.medianSoldPrice)} r={5.5} fill={NAVY} stroke="#fff" strokeWidth={2.5} />
              </>
            ) : (
              <circle cx={x(points.length - 1)} cy={yPrice(last.medianSoldPrice)} r={4.5} fill={NAVY} stroke="#fff" strokeWidth={2} />
            )}
            {points.map((p, i) =>
              showTick(i, points.length, every) ? (
                <text key={`l-${p.month}`} x={x(i)} y={height - 8} textAnchor={tickAnchor(x(i), width)} fontSize="11" fill={AXIS}>
                  {shortMonth(p.month)}
                </text>
              ) : null,
            )}
          </svg>
        ) : null}
        {hovered && active !== null ? (
          <Tooltip
            x={x(active)}
            width={width}
            title={formatMonthLabel(hovered.month)}
            rows={[
              { label: "Median sold", value: formatPrice(hovered.medianSoldPrice), swatch: NAVY },
              { label: "Homes sold", value: formatNumber(hovered.unitsSold), swatch: "#9fb2c8" },
              ...(hovered.avgDaysOnMarket != null ? [{ label: "Days on market", value: String(Math.round(hovered.avgDaysOnMarket)) }] : []),
              ...(hovered.saleToListRatio != null ? [{ label: "Sale-to-list", value: `${(hovered.saleToListRatio * 100).toFixed(1)}%` }] : []),
            ]}
          />
        ) : null}
      </div>
      <SrTable
        caption="Median sold price and homes sold by month"
        head={["Month", "Median sold", "Homes sold"]}
        rows={points.map((p) => [formatMonthLabel(p.month), formatPrice(p.medianSoldPrice), formatNumber(p.unitsSold)])}
      />
    </figure>
  );
}

/* ------------------------------------------------ sold and new listings */

export function SoldNewChart({ rows, note }: { rows: ActivityRow[]; note?: string | null }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const hasSold = rows.some((r) => r.sold !== null);
  const hasNew = rows.some((r) => r.newListings !== null);
  const points = rows.filter((r) => (r.sold ?? 0) > 0 || (r.newListings ?? 0) > 0);

  if (points.length < 2 || (!hasSold && !hasNew)) {
    return (
      <Empty>
        <p>Not enough months of sales or new listings to chart.</p>
        {note ? <p className="mt-1 text-[12px] text-ink-subtle">{note}</p> : null}
      </Empty>
    );
  }

  const height = 280;
  const inset = { top: 12, right: 12, bottom: 30, left: 48 };
  const plotW = Math.max(0, width - inset.left - inset.right);
  const plotH = height - inset.top - inset.bottom;
  const scale = niceScale(0, Math.max(...points.flatMap((r) => [r.sold ?? 0, r.newListings ?? 0]), 1), 4);
  const band = plotW / points.length;
  const barW = Math.max(4, Math.min(26, band * 0.55));
  const x = (i: number) => inset.left + band * i + band / 2;
  const y = (v: number) => inset.top + plotH - (v / scale.hi) * plotH;
  const every = labelStep(points.length, plotW);
  const hovered = active !== null ? points[active] : null;
  const last = points.at(-1)!;
  const sellThrough =
    last.sold !== null && last.newListings ? Math.round((last.sold / last.newListings) * 100) : null;

  return (
    <figure>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        {last.sold !== null ? (
          <Headline value={formatNumber(last.sold)} label={`sold in ${formatMonthLabel(last.month)}`} change={null} />
        ) : last.newListings !== null ? (
          <Headline value={formatNumber(last.newListings)} label={`new listings in ${formatMonthLabel(last.month)}`} change={null} />
        ) : (
          <span />
        )}
        <Legend
          items={[
            ...(hasSold ? [{ label: "Sold", swatch: barSwatch(NAVY) }] : []),
            ...(hasNew ? [{ label: "New listings", swatch: lineSwatch(GOLD) }] : []),
          ]}
        />
      </div>
      <div ref={ref} className="relative w-full min-w-0 overflow-hidden" style={{ height }} onMouseLeave={() => setActive(null)}>
        {width > 0 ? (
          <svg
            className="absolute left-0 top-0 block"
            width={width}
            height={height}
            role="img"
            aria-label="Homes sold and new listings by month"
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const i = Math.floor((e.clientX - rect.left - inset.left) / (band || 1));
              setActive(Math.min(points.length - 1, Math.max(0, i)));
            }}
          >
            {scale.ticks.map((tick) => (
              <g key={tick}>
                <line x1={inset.left} x2={width - inset.right} y1={y(tick)} y2={y(tick)} stroke={GRID} />
                <text x={inset.left - 10} y={y(tick) + 4} textAnchor="end" fontSize="11" fill={AXIS}>
                  {formatNumber(tick)}
                </text>
              </g>
            ))}
            {active !== null ? (
              <rect x={inset.left + band * active} y={inset.top} width={band} height={plotH} rx={6} fill="#1b2e4b" opacity={0.04} />
            ) : null}
            {hasSold
              ? points.map((r, i) => {
                  const h = ((r.sold ?? 0) / scale.hi) * plotH;
                  return (
                    <path
                      key={`b-${r.month}`}
                      d={roundedTopBar(x(i) - barW / 2, inset.top + plotH - h, barW, h, Math.min(5, barW / 2))}
                      fill={NAVY}
                      opacity={active === null || active === i ? 0.92 : 0.45}
                    />
                  );
                })
              : null}
            {hasNew ? (
              <>
                <path
                  d={smoothLinePath(points.map((r, i) => ({ x: x(i), y: y(r.newListings ?? 0) })))}
                  fill="none"
                  stroke={GOLD}
                  strokeWidth={2.75}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {points.map((r, i) => (
                  <circle
                    key={`n-${r.month}`}
                    cx={x(i)}
                    cy={y(r.newListings ?? 0)}
                    r={active === i ? 5.5 : 3.5}
                    fill="#fff"
                    stroke={GOLD_DEEP}
                    strokeWidth={2}
                  />
                ))}
              </>
            ) : null}
            {points.map((r, i) =>
              showTick(i, points.length, every) ? (
                <text key={`l-${r.month}`} x={x(i)} y={height - 8} textAnchor={tickAnchor(x(i), width)} fontSize="11" fill={AXIS}>
                  {shortMonth(r.month)}
                </text>
              ) : null,
            )}
          </svg>
        ) : null}
        {hovered && active !== null ? (
          <Tooltip
            x={x(active)}
            width={width}
            title={formatMonthLabel(hovered.month)}
            rows={[
              ...(hovered.sold !== null ? [{ label: "Sold", value: formatNumber(hovered.sold), swatch: NAVY }] : []),
              ...(hovered.newListings !== null ? [{ label: "New listings", value: formatNumber(hovered.newListings), swatch: GOLD }] : []),
              ...(hovered.sold !== null && hovered.newListings
                ? [{ label: "Sold vs new", value: `${Math.round((hovered.sold / hovered.newListings) * 100)}%` }]
                : []),
            ]}
          />
        ) : null}
      </div>
      {note || sellThrough !== null ? (
        <p className="mt-3 text-[12px] text-ink-muted">
          {sellThrough !== null
            ? `In ${formatMonthLabel(last.month)}, ${sellThrough} homes sold for every 100 newly listed. `
            : ""}
          {note}
        </p>
      ) : null}
      <SrTable
        caption="Homes sold and new listings by month"
        head={["Month", ...(hasSold ? ["Sold"] : []), ...(hasNew ? ["New listings"] : [])]}
        rows={points.map((r) => [
          formatMonthLabel(r.month),
          ...(hasSold ? [r.sold === null ? "" : formatNumber(r.sold)] : []),
          ...(hasNew ? [r.newListings === null ? "" : formatNumber(r.newListings)] : []),
        ])}
      />
    </figure>
  );
}

function roundedTopBar(x: number, y: number, w: number, h: number, r: number) {
  if (h <= 0) return "";
  const radius = Math.min(r, h);
  return `M${x},${y + h} V${y + radius} Q${x},${y} ${x + radius},${y} H${x + w - radius} Q${x + w},${y} ${x + w},${y + radius} V${y + h} Z`;
}

/* -------------------------------------------------------- days on market */

export function DaysOnMarketTrend({ rows }: { rows: Array<{ month: string; days: number }> }) {
  const id = useId().replace(/:/g, "");
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  if (rows.length < 2) return <Empty>Not enough months to chart days on market.</Empty>;

  const first = rows[0]!;
  const last = rows.at(-1)!;
  const change = first.days > 0 ? ((last.days - first.days) / first.days) * 100 : null;
  const average = rows.reduce((sum, r) => sum + r.days, 0) / rows.length;

  const height = 280;
  const inset = { top: 12, right: 14, bottom: 30, left: 40 };
  const plotW = Math.max(0, width - inset.left - inset.right);
  const plotH = height - inset.top - inset.bottom;
  // From zero: a 74→99 axis made a few days look like a doubling.
  const scale = niceScale(0, Math.max(...rows.map((r) => r.days)) * 1.1, 4);
  const step = plotW / (rows.length - 1);
  const x = (i: number) => inset.left + i * step;
  const y = (v: number) => inset.top + plotH - (v / scale.hi) * plotH;
  const coords = rows.map((r, i) => ({ x: x(i), y: y(r.days) }));
  const every = labelStep(rows.length, plotW);
  const hovered = active !== null ? rows[active] : null;

  return (
    <figure>
      <div className="mb-4">
        <Headline
          value={`${Math.round(last.days)} days`}
          label={formatMonthLabel(last.month)}
          change={change}
          changeLabel={`since ${shortMonth(first.month)}`}
          goodWhenUp={false}
        />
      </div>
      <div ref={ref} className="relative w-full min-w-0 overflow-hidden" style={{ height }} onMouseLeave={() => setActive(null)}>
        {width > 0 ? (
          <svg
            className="absolute left-0 top-0 block"
            width={width}
            height={height}
            role="img"
            aria-label="Average days on market by month"
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const i = Math.round((e.clientX - rect.left - inset.left) / (step || 1));
              setActive(Math.min(rows.length - 1, Math.max(0, i)));
            }}
          >
            <defs>
              <linearGradient id={`dom-${id}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={GOLD} stopOpacity="0.28" />
                <stop offset="100%" stopColor={GOLD} stopOpacity="0" />
              </linearGradient>
            </defs>
            {scale.ticks.map((tick) => (
              <g key={tick}>
                <line x1={inset.left} x2={width - inset.right} y1={y(tick)} y2={y(tick)} stroke={GRID} />
                <text x={inset.left - 8} y={y(tick) + 4} textAnchor="end" fontSize="11" fill={AXIS}>
                  {tick}
                </text>
              </g>
            ))}
            <line x1={inset.left} x2={width - inset.right} y1={y(average)} y2={y(average)} stroke={GOLD_DEEP} strokeDasharray="5 5" strokeOpacity={0.7} />
            <text x={width - inset.right} y={y(average) - 6} textAnchor="end" fontSize="10.5" fill={GOLD_DEEP}>
              avg {Math.round(average)}
            </text>
            <path d={smoothAreaPath(coords, inset.top + plotH)} fill={`url(#dom-${id})`} />
            <path d={smoothLinePath(coords)} fill="none" stroke={GOLD_DEEP} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
            {active !== null ? (
              <>
                <line x1={x(active)} x2={x(active)} y1={inset.top} y2={inset.top + plotH} stroke={NAVY} strokeOpacity={0.18} strokeDasharray="4 4" />
                <circle cx={x(active)} cy={y(rows[active]!.days)} r={5.5} fill={GOLD_DEEP} stroke="#fff" strokeWidth={2.5} />
              </>
            ) : (
              <circle cx={x(rows.length - 1)} cy={y(last.days)} r={4.5} fill={GOLD_DEEP} stroke="#fff" strokeWidth={2} />
            )}
            {rows.map((r, i) =>
              showTick(i, rows.length, every) ? (
                <text key={`l-${r.month}`} x={x(i)} y={height - 8} textAnchor={tickAnchor(x(i), width)} fontSize="11" fill={AXIS}>
                  {shortMonth(r.month)}
                </text>
              ) : null,
            )}
          </svg>
        ) : null}
        {hovered && active !== null ? (
          <Tooltip
            x={x(active)}
            width={width}
            title={formatMonthLabel(hovered.month)}
            rows={[
              { label: "Days on market", value: String(Math.round(hovered.days)), swatch: GOLD_DEEP },
              { label: "Period average", value: String(Math.round(average)) },
            ]}
          />
        ) : null}
      </div>
      <SrTable
        caption="Average days on market by month"
        head={["Month", "Days"]}
        rows={rows.map((r) => [formatMonthLabel(r.month), String(Math.round(r.days))])}
      />
    </figure>
  );
}

function SrTable({ caption, head, rows }: { caption: string; head: string[]; rows: string[][] }) {
  return (
    <table className="sr-only">
      <caption>{caption}</caption>
      <thead>
        <tr>
          {head.map((cell) => (
            <th key={cell} scope="col">
              {cell}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row[0]}>
            {row.map((cell, i) => (i === 0 ? <th key={i} scope="row">{cell}</th> : <td key={i}>{cell}</td>))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
