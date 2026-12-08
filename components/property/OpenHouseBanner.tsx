const TORONTO = "America/Toronto";

function part(date: Date, options: Intl.DateTimeFormatOptions): string {
  return date.toLocaleString("en-CA", { timeZone: TORONTO, ...options });
}

/** "2026-12-08" for the Toronto calendar day of `date`. */
function torontoDay(date: Date): string {
  return date.toLocaleDateString("en-CA", { timeZone: TORONTO });
}

/** "Today" / "Tomorrow" / "Saturday", in Toronto time. */
function relativeDay(start: Date, now: Date): string {
  const day = torontoDay(start);
  if (day === torontoDay(now)) return "Today";
  if (day === torontoDay(new Date(now.getTime() + 86_400_000))) return "Tomorrow";
  return part(start, { weekday: "long" });
}

/** 20261208T180000Z, the form Google Calendar links take. */
function calendarStamp(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/**
 * The open house, shown prominently under the address on the listing page:
 * a date tile, the day ("Today", "Tomorrow" or the weekday) and the time
 * window in Toronto time, with Add to calendar and, for a livestream, Join.
 */
export function OpenHouseBanner({
  start,
  end,
  livestreamUrl,
  address,
}: {
  start: string;
  end: string | null;
  livestreamUrl: string | null;
  address: string;
}) {
  const startDate = new Date(start);
  if (Number.isNaN(startDate.getTime())) return null;
  const endDate = end ? new Date(end) : null;
  const validEnd = endDate && !Number.isNaN(endDate.getTime()) ? endDate : null;
  const now = new Date();
  const live = validEnd ? startDate <= now && now <= validEnd : false;

  const time = (date: Date) => part(date, { hour: "numeric", minute: "2-digit" });
  const window = validEnd ? `${time(startDate)} – ${time(validEnd)}` : `From ${time(startDate)}`;
  const day = relativeDay(startDate, now);
  const fullDate = part(startDate, { weekday: "long", month: "long", day: "numeric" });

  const calendarHref =
    "https://calendar.google.com/calendar/render?" +
    new URLSearchParams({
      action: "TEMPLATE",
      text: `Open house: ${address}`,
      dates: `${calendarStamp(startDate)}/${calendarStamp(validEnd ?? new Date(startDate.getTime() + 2 * 3_600_000))}`,
      location: address,
      ...(livestreamUrl ? { details: `Livestream: ${livestreamUrl}` } : {}),
    }).toString();

  const label = livestreamUrl ? "Livestream open house" : "Open house";

  return (
    <section
      aria-label={label}
      className="mt-4 flex flex-col gap-4 rounded-2xl border border-gold/50 bg-gold/10 p-4 sm:flex-row sm:items-center sm:p-5"
    >
      <div className="flex min-w-0 flex-1 items-center gap-4">
        <div
          aria-hidden="true"
          className="flex w-16 shrink-0 flex-col overflow-hidden rounded-xl bg-surface text-center shadow-card ring-1 ring-gold/40"
        >
          <span className="bg-navy py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-white">
            {part(startDate, { month: "short" }).replace(".", "")}
          </span>
          <span className="pt-1 text-[26px] font-bold leading-none text-ink">{part(startDate, { day: "numeric" })}</span>
          <span className="pb-1.5 text-[11px] font-semibold uppercase text-ink-muted">
            {part(startDate, { weekday: "short" }).replace(".", "")}
          </span>
        </div>
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-[12px] font-bold uppercase tracking-[0.12em] text-gold-deep">
            {live ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-negative px-2 py-0.5 text-[11px] tracking-[0.08em] text-white">
                <span className="size-1.5 animate-pulse rounded-full bg-white" aria-hidden="true" />
                Happening now
              </span>
            ) : null}
            {label}
          </p>
          <p className="mt-0.5 text-[20px] font-bold leading-tight text-ink sm:text-[22px]">
            {day} · {window}
          </p>
          <p className="mt-0.5 text-[13px] text-ink-muted">
            {day === part(startDate, { weekday: "long" }) ? fullDate.replace(/^[^,]+,\s*/, "") : fullDate} · Toronto time
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 sm:shrink-0 sm:flex-col">
        {livestreamUrl ? (
          <a
            href={livestreamUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 items-center justify-center rounded-control bg-navy px-4 text-[13px] font-semibold text-white transition-colors hover:bg-navy-deep"
          >
            Join livestream
          </a>
        ) : null}
        <a
          href={calendarHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-control border border-line bg-surface px-4 text-[13px] font-semibold text-ink transition-colors hover:border-navy hover:text-navy"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <rect x="3.5" y="5" width="17" height="15.5" rx="2" stroke="currentColor" strokeWidth="1.6" />
            <path d="M3.5 10h17M8 3v4M16 3v4M12 13v5M9.5 15.5h5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
          Add to calendar
        </a>
      </div>
    </section>
  );
}
