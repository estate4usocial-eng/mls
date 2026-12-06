"use client";

import { useState } from "react";
import Link from "next/link";
import { kindStyle } from "@/components/studio/activity/kinds";
import { CardHeader } from "@/components/studio/ui/Card";
import { hrefWith } from "@/components/studio/ui/ListToolbar";
import type { ActivityTimelineItem } from "@/lib/api/studioActivity";
import { cn } from "@/lib/utils/cn";
import { EMPTY, formatNumber, formatPrice } from "@/lib/utils/format";

/** Times are shown in the brokerage's local time, not the server's (UTC). */
const TIME_ZONE = "America/Toronto";

export const ACTIVITY_FILTERS = [
  { id: "", label: "All events", kinds: null },
  { id: "views", label: "Views", kinds: ["listing_view", "precon_view"] },
  { id: "precon", label: "Pre-con clicks", kinds: ["precon_floor_plans", "precon_pricing", "precon_contact"] },
  { id: "searches", label: "Searches", kinds: ["search", "ai_assist"] },
  { id: "leads", label: "Leads", kinds: ["inquiry", "precon_contact"] },
] as const;

/**
 * The Activity timeline with its filter chips. Filtering only narrows rows the
 * page already has, so it happens here, in place: no navigation, no reload, no
 * jump back to the top. The URL's `kind` is kept in sync with replaceState so
 * a refresh or shared link opens on the same filter.
 */
export function ActivityTimelineSection({
  rows,
  days,
  userId,
  initialKind,
}: {
  rows: ActivityTimelineItem[];
  days: number;
  userId: number | null;
  initialKind: string;
}) {
  const [kind, setKind] = useState(
    ACTIVITY_FILTERS.some((f) => f.id === initialKind) ? initialKind : "",
  );
  const filter = ACTIVITY_FILTERS.find((f) => f.id === kind) ?? ACTIVITY_FILTERS[0];
  const timeline = filter.kinds ? rows.filter((row) => (filter.kinds as readonly string[]).includes(row.kind)) : rows;
  const countFor = (f: (typeof ACTIVITY_FILTERS)[number]) =>
    f.kinds ? rows.filter((row) => (f.kinds as readonly string[]).includes(row.kind)).length : rows.length;

  function choose(next: string) {
    setKind(next);
    const url = new URL(window.location.href);
    if (next) url.searchParams.set("kind", next);
    else url.searchParams.delete("kind");
    window.history.replaceState(window.history.state, "", url);
  }

  return (
      <section className="rounded-studio-card border border-studio-line bg-white shadow-studio">
        <div className="p-4 pb-0 sm:p-5 sm:pb-0">
          <CardHeader
            title={userId ? `Timeline for user #${userId}` : "Recent activity"}
            description="Every event with its property, price and who did it."
          />
        </div>
        <nav aria-label="Filter events" className="flex gap-1.5 overflow-x-auto px-4 pb-3 pt-3 sm:px-5">
          {ACTIVITY_FILTERS.map((f) => {
            const active = f.id === filter.id;
            return (
              <button
                key={f.id || "all"}
                type="button"
                onClick={() => choose(f.id)}
                aria-pressed={active}
                className={cn(
                  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-caption font-semibold transition-colors",
                  active ? "border-studio-ink bg-studio-ink text-white" : "border-studio-line bg-white text-studio-ink-soft hover:bg-studio-hover",
                )}
              >
                {f.label}
                <span className={cn("tabular-nums", active ? "text-white/70" : "text-studio-subtle")}>{countFor(f)}</span>
              </button>
            );
          })}
        </nav>
        {timeline.length === 0 ? (
          <p className="border-t border-studio-line-soft px-5 py-12 text-center text-small text-studio-muted">
            No {filter.id ? filter.label.toLowerCase() : "events"} in this window yet.
          </p>
        ) : (
          <Timeline rows={timeline} days={days} />
        )}
      </section>
  );
}

function Timeline({ rows, days }: { rows: ActivityTimelineItem[]; days: number }) {
  const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });
  const dayLabel = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, weekday: "long", month: "long", day: "numeric" });
  const timeLabel = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, hour: "numeric", minute: "2-digit" });
  const now = new Date();
  const today = dayKey.format(now);
  const yesterday = dayKey.format(new Date(now.getTime() - 86_400_000));

  const groups: Array<{ key: string; label: string; rows: ActivityTimelineItem[] }> = [];
  for (const row of rows) {
    const date = new Date(row.at);
    const valid = !Number.isNaN(date.getTime());
    const key = valid ? dayKey.format(date) : "unknown";
    let group = groups[groups.length - 1];
    if (!group || group.key !== key) {
      group = {
        key,
        label: !valid ? "Unknown date" : key === today ? "Today" : key === yesterday ? "Yesterday" : dayLabel.format(date),
        rows: [],
      };
      groups.push(group);
    }
    group.rows.push(row);
  }

  return (
    <div className="border-t border-studio-line-soft">
      {groups.map((group) => (
        <section key={group.key} aria-label={group.label}>
          <h3 className="sticky top-0 z-[1] flex items-center gap-2 border-b border-studio-line-soft bg-studio-soft/95 px-4 py-2 text-[0.6875rem] font-bold uppercase tracking-[0.1em] text-studio-muted backdrop-blur sm:px-5">
            {group.label}
            <span className="font-semibold normal-case tracking-normal text-studio-subtle">
              · {group.rows.length} event{group.rows.length === 1 ? "" : "s"}
            </span>
          </h3>
          <ol className="divide-y divide-studio-line-soft">
            {group.rows.map((row, index) => {
              const kind = kindStyle(row.kind);
              const date = new Date(row.at);
              return (
                <li key={`${row.at}-${row.kind}-${index}`} className="flex gap-3 px-4 py-3 sm:px-5">
                  <span className={cn("mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full", kind.tone)} aria-hidden>
                    <kind.Icon className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className="text-caption font-semibold text-studio-ink">{kind.label}</span>
                      {row.intent ? <span className="text-caption capitalize text-studio-muted">· {row.intent.replace(/_/g, " ")}</span> : null}
                    </div>
                    <Subject row={row} />
                  </div>
                  <div className="shrink-0 text-right">
                    <time dateTime={row.at} className="block text-caption tabular-nums text-studio-muted">
                      {Number.isNaN(date.getTime()) ? row.at : timeLabel.format(date)}
                    </time>
                    {row.userEmail ? (
                      <Link
                        href={
                          row.userId
                            ? `/studio/users/${row.userId}`
                            : hrefWith("/studio/activity", { days: days !== 30 ? days : undefined, user: row.userEmail })
                        }
                        className="mt-0.5 block max-w-[12rem] truncate text-caption font-medium text-studio-ink underline-offset-2 hover:underline"
                        title={row.userId ? `Open ${row.userEmail}'s activity profile` : `Show only ${row.userEmail}`}
                      >
                        {row.userEmail}
                      </Link>
                    ) : (
                      <span className="mt-0.5 block text-caption text-studio-subtle">Guest</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}

function Subject({ row }: { row: ActivityTimelineItem }) {
  const title = row.address || row.label || EMPTY;
  const facts: string[] = [];
  if (row.price != null && !row.detail?.includes("$")) facts.push(formatPrice(row.price));
  if (row.beds != null && !row.detail?.includes("bed")) facts.push(`${formatNumber(row.beds)} bed`);
  if (row.baths != null && !row.detail?.includes("bath")) facts.push(`${formatNumber(row.baths)} bath`);
  if (row.mls && !row.detail?.includes(row.mls)) facts.push(`MLS® ${row.mls}`);
  if (row.city && !title.includes(row.city)) facts.push(row.city);

  return (
    <div className="mt-0.5 min-w-0">
      {row.href ? (
        <Link href={row.href} target="_blank" className="block truncate text-small font-medium text-studio-ink underline-offset-2 hover:underline">
          {title}
        </Link>
      ) : (
        <span className="block truncate text-small font-medium text-studio-ink">{title}</span>
      )}
      {row.detail || facts.length ? (
        <p className="text-caption text-studio-muted">{[row.detail, ...facts].filter(Boolean).join(" · ")}</p>
      ) : null}
      {row.message ? (
        <p className="mt-1.5 rounded-lg border-l-2 border-studio-accent bg-studio-soft px-2.5 py-1.5 text-caption text-studio-ink-soft">{row.message}</p>
      ) : null}
    </div>
  );
}

