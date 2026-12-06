"use client";

import { useState } from "react";

/** Validated against the white card: lightness band, chroma floor, ≥3:1 contrast. */
const BAR = "#b07d1e";
const BAR_HOVER = "#8a6116";

const dayLabel = new Intl.DateTimeFormat("en-CA", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" });
const axisLabel = new Intl.DateTimeFormat("en-CA", { timeZone: "UTC", month: "short", day: "numeric" });

/**
 * Events per day for one user. Single series, so no legend: the card title
 * names it. Each bar has a hover/focus tooltip; a visually hidden table gives
 * screen readers the same numbers.
 */
export function ActivityChart({ daily }: { daily: { date: string; count: number }[] }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(1, ...daily.map((d) => d.count));
  const total = daily.reduce((sum, d) => sum + d.count, 0);
  const n = daily.length;
  const ticks = n > 1 ? [0, Math.floor((n - 1) / 2), n - 1] : [0];
  const parse = (iso: string) => new Date(`${iso}T00:00:00Z`);

  if (total === 0) {
    return (
      <p className="rounded-[10px] border border-dashed border-studio-line bg-studio-soft py-10 text-center text-small text-studio-muted">
        No activity in this window.
      </p>
    );
  }

  const point = active !== null ? daily[active] : null;

  return (
    <div>
      <div className="relative">
        {/* Recessive gridline at the max value. */}
        <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-studio-line-soft" aria-hidden />
        <span className="pointer-events-none absolute -top-2 right-0 bg-white pl-1 text-[0.625rem] tabular-nums text-studio-subtle" aria-hidden>
          {max}
        </span>
        <div
          className="flex h-36 items-end gap-[2px] border-b border-studio-line"
          role="img"
          aria-label={`${total} events over ${n} days, busiest day ${max} events.`}
          onMouseLeave={() => setActive(null)}
        >
          {daily.map((d, index) => {
            const height = d.count ? Math.max(4, (d.count / max) * 100) : 0;
            return (
              <button
                key={d.date}
                type="button"
                tabIndex={d.count ? 0 : -1}
                onMouseEnter={() => setActive(index)}
                onFocus={() => setActive(index)}
                onBlur={() => setActive(null)}
                className="group relative flex h-full min-w-0 flex-1 items-end focus:outline-none"
                aria-label={`${dayLabel.format(parse(d.date))}: ${d.count} events`}
              >
                <span
                  className="block w-full rounded-t-[4px] transition-colors"
                  style={{ height: `${height}%`, background: active === index ? BAR_HOVER : BAR, minHeight: d.count ? 2 : 0 }}
                />
              </button>
            );
          })}
        </div>
        {point ? (
          <div
            className="pointer-events-none absolute -top-9 z-10 -translate-x-1/2 whitespace-nowrap rounded-md bg-studio-ink px-2 py-1 text-caption text-white shadow-studio"
            style={{ left: `${((active! + 0.5) / n) * 100}%` }}
            role="status"
          >
            <span className="font-semibold tabular-nums">{point.count}</span> event{point.count === 1 ? "" : "s"} ·{" "}
            {dayLabel.format(parse(point.date))}
          </div>
        ) : null}
      </div>
      <div className="relative mt-1.5 h-4 text-[0.625rem] tabular-nums text-studio-subtle" aria-hidden>
        {ticks.map((i, k) => (
          <span
            key={i}
            className="absolute"
            style={
              k === 0
                ? { left: 0 }
                : k === ticks.length - 1
                  ? { right: 0 }
                  : { left: `${((i + 0.5) / n) * 100}%`, transform: "translateX(-50%)" }
            }
          >
            {axisLabel.format(parse(daily[i].date))}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>Events per day</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Events</th>
          </tr>
        </thead>
        <tbody>
          {daily
            .filter((d) => d.count)
            .map((d) => (
              <tr key={d.date}>
                <td>{dayLabel.format(parse(d.date))}</td>
                <td>{d.count}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
