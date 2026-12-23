"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2, Monitor } from "lucide-react";
import { kindStyle } from "@/components/studio/activity/kinds";
import { mapTimelinePage, type UserTimelineItem, type UserTimelinePage } from "@/lib/api/studioUsers";
import { cn } from "@/lib/utils/cn";
import { formatPrice } from "@/lib/utils/format";
import { STUDIO_TIME_ZONE } from "./format";

const FILTERS = [
  { id: "", label: "Everything" },
  { id: "views", label: "Views" },
  { id: "searches", label: "Searches" },
  { id: "saves", label: "Saves & alerts" },
  { id: "precon", label: "Pre-con" },
  { id: "leads", label: "Leads" },
] as const;

const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: STUDIO_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });
const dayLabel = new Intl.DateTimeFormat("en-CA", { timeZone: STUDIO_TIME_ZONE, weekday: "long", month: "long", day: "numeric", year: "numeric" });
const timeLabel = new Intl.DateTimeFormat("en-CA", { timeZone: STUDIO_TIME_ZONE, hour: "numeric", minute: "2-digit" });

/**
 * Every event one user left, newest first, grouped by day. Filter chips and
 * "Load more" page through `/api/studio/users/<id>/timeline` with the
 * backend's cursor, so long histories stay fast.
 */
export function UserTimeline({ userId, initial }: { userId: number; initial: UserTimelinePage }) {
  const [filter, setFilter] = useState("");
  const [rows, setRows] = useState<UserTimelineItem[]>(initial.results);
  const [cursor, setCursor] = useState<string | null>(initial.nextBefore);
  const [loading, setLoading] = useState<"more" | "filter" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load(kind: string, before: string | null, mode: "more" | "filter") {
    setLoading(mode);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (kind) params.set("kind", kind);
      if (before) params.set("before", before);
      const res = await fetch(`/api/studio/users/${userId}/timeline?${params}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Could not load activity.");
      const page = (await res.json()) as UserTimelinePage | Record<string, unknown>;
      const mapped = "nextBefore" in page ? (page as UserTimelinePage) : mapTimelinePage(page as Record<string, unknown>);
      setRows((current) => (mode === "more" ? [...current, ...mapped.results] : mapped.results));
      setCursor(mapped.nextBefore);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load activity.");
    } finally {
      setLoading(null);
    }
  }

  function chooseFilter(id: string) {
    if (id === filter) return;
    setFilter(id);
    if (!id) {
      setRows(initial.results);
      setCursor(initial.nextBefore);
      setError(null);
      return;
    }
    void load(id, null, "filter");
  }

  const groups: Array<{ key: string; label: string; rows: UserTimelineItem[] }> = [];
  for (const row of rows) {
    const date = new Date(row.at);
    const valid = !Number.isNaN(date.getTime());
    const key = valid ? dayKey.format(date) : "unknown";
    let group = groups[groups.length - 1];
    if (!group || group.key !== key) {
      group = { key, label: valid ? dayLabel.format(date) : "Unknown date", rows: [] };
      groups.push(group);
    }
    group.rows.push(row);
  }

  return (
    <div>
      <nav aria-label="Filter events" className="flex gap-1.5 overflow-x-auto px-4 pb-3 sm:px-5">
        {FILTERS.map((f) => {
          const active = f.id === filter;
          return (
            <button
              key={f.id || "all"}
              type="button"
              onClick={() => chooseFilter(f.id)}
              aria-pressed={active}
              className={cn(
                "inline-flex h-8 shrink-0 items-center rounded-full border px-3 text-caption font-semibold transition-colors",
                active ? "border-studio-ink bg-studio-ink text-white" : "border-studio-line bg-white text-studio-ink-soft hover:bg-studio-hover",
              )}
            >
              {f.label}
            </button>
          );
        })}
      </nav>

      <div className={cn("border-t border-studio-line-soft transition-opacity", loading === "filter" && "opacity-50")} aria-busy={loading !== null}>
        {rows.length === 0 && !loading ? (
          <p className="px-5 py-12 text-center text-small text-studio-muted">Nothing recorded for this filter yet.</p>
        ) : (
          groups.map((group) => (
            <section key={group.key} aria-label={group.label}>
              <h3 className="sticky top-0 z-[1] flex items-center gap-2 border-b border-studio-line-soft bg-studio-soft/95 px-4 py-2 text-[0.6875rem] font-bold uppercase tracking-[0.1em] text-studio-muted backdrop-blur sm:px-5">
                {group.label}
                <span className="font-semibold normal-case tracking-normal text-studio-subtle">
                  · {group.rows.length} event{group.rows.length === 1 ? "" : "s"}
                </span>
              </h3>
              <ol className="divide-y divide-studio-line-soft">
                {group.rows.map((row, index) => (
                  <TimelineRow key={`${row.at}-${row.kind}-${index}`} row={row} />
                ))}
              </ol>
            </section>
          ))
        )}
      </div>

      {error ? <p className="border-t border-studio-line-soft px-5 py-3 text-caption text-studio-danger">{error}</p> : null}
      {cursor ? (
        <div className="border-t border-studio-line-soft p-3 text-center">
          <button
            type="button"
            onClick={() => void load(filter, cursor, "more")}
            disabled={loading !== null}
            className="inline-flex h-9 items-center gap-2 rounded-[9px] border border-studio-line bg-white px-4 text-small font-semibold text-studio-ink transition-colors hover:bg-studio-hover disabled:opacity-60"
          >
            {loading === "more" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
            {loading === "more" ? "Loading…" : "Load older activity"}
          </button>
        </div>
      ) : rows.length ? (
        <p className="border-t border-studio-line-soft px-5 py-3 text-center text-caption text-studio-subtle">Start of this user&apos;s history.</p>
      ) : null}
    </div>
  );
}

function TimelineRow({ row }: { row: UserTimelineItem }) {
  const kind = kindStyle(row.kind);
  const date = new Date(row.at);
  const extra: string[] = [];
  if (row.price != null && !row.detail?.includes("$")) extra.push(formatPrice(row.price));
  const detail = [row.detail, ...extra].filter(Boolean).join(" · ");

  return (
    <li className="flex gap-3 px-4 py-3 sm:px-5">
      <span className={cn("mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full", kind.tone)} aria-hidden>
        <kind.Icon className="h-3.5 w-3.5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-caption font-semibold text-studio-ink">{kind.label}</p>
        {row.href ? (
          <Link
            href={row.href}
            target={row.internal ? undefined : "_blank"}
            className="block truncate text-small font-medium text-studio-ink underline-offset-2 hover:underline"
          >
            {row.label}
          </Link>
        ) : (
          <p className="truncate text-small font-medium text-studio-ink">{row.label}</p>
        )}
        {detail ? <p className="line-clamp-2 text-caption text-studio-muted">{detail}</p> : null}
        {row.message ? (
          <p className="mt-1.5 rounded-lg border-l-2 border-studio-accent bg-studio-soft px-2.5 py-1.5 text-caption text-studio-ink-soft">
            {row.message}
          </p>
        ) : null}
      </div>
      <div className="shrink-0 text-right">
        <time dateTime={row.at} className="block text-caption tabular-nums text-studio-muted">
          {Number.isNaN(date.getTime()) ? row.at : timeLabel.format(date)}
        </time>
        {row.device ? (
          <span className="mt-0.5 inline-flex items-center gap-1 text-[0.6875rem] text-studio-subtle">
            <Monitor className="h-3 w-3" aria-hidden />
            {row.device}
          </span>
        ) : null}
      </div>
    </li>
  );
}
