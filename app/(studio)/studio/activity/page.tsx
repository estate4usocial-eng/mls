import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  BellRing,
  Building2,
  DollarSign,
  Eye,
  FileSignature,
  LayoutTemplate,
  Mail,
  MessageSquare,
  Phone,
  Search,
  Sparkles,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { Banner } from "@/components/studio/ui/Banner";
import { CardHeader } from "@/components/studio/ui/Card";
import { PageHeader } from "@/components/studio/ui/PageHeader";
import { StatCard, StatGrid } from "@/components/studio/ui/StatCard";
import { RankList, SearchForm, SegmentedLinks, hrefWith } from "@/components/studio/ui/ListToolbar";
import { ApiError } from "@/lib/api/client";
import { getStudioActivity, type ActivityTimelineItem, type StudioActivity } from "@/lib/api/studioActivity";
import { requireStudioAccess } from "@/lib/auth/session";
import { cn } from "@/lib/utils/cn";
import { EMPTY, formatNumber, formatPrice } from "@/lib/utils/format";

export const metadata: Metadata = { title: "Activity" };
export const dynamic = "force-dynamic";

/** Times are shown in the brokerage's local time, not the server's (UTC). */
const TIME_ZONE = "America/Toronto";

const KINDS: Record<string, { label: string; Icon: LucideIcon; tone: string }> = {
  listing_view: { label: "Listing view", Icon: Eye, tone: "bg-[#eef3f8] text-[#2f5578]" },
  precon_view: { label: "Pre-con view", Icon: Building2, tone: "bg-[#eef3f8] text-[#2f5578]" },
  precon_floor_plans: { label: "Floor plans", Icon: LayoutTemplate, tone: "bg-studio-accent-soft text-studio-accent-dark" },
  precon_pricing: { label: "Pricing", Icon: DollarSign, tone: "bg-studio-accent-soft text-studio-accent-dark" },
  precon_contact: { label: "Contact", Icon: Phone, tone: "bg-studio-success-soft text-studio-success" },
  search: { label: "Search", Icon: Search, tone: "bg-studio-chip text-studio-ink-soft" },
  ai_assist: { label: "Assistant", Icon: Sparkles, tone: "bg-[#f3eefb] text-[#5b3f8c]" },
  inquiry: { label: "Inquiry", Icon: MessageSquare, tone: "bg-studio-success-soft text-studio-success" },
};
const FALLBACK_KIND = { label: "Event", Icon: Eye, tone: "bg-studio-chip text-studio-ink-soft" };

const FILTERS = [
  { id: "", label: "All events", kinds: null },
  { id: "views", label: "Views", kinds: ["listing_view", "precon_view"] },
  { id: "precon", label: "Pre-con clicks", kinds: ["precon_floor_plans", "precon_pricing", "precon_contact"] },
  { id: "searches", label: "Searches", kinds: ["search", "ai_assist"] },
  { id: "leads", label: "Leads", kinds: ["inquiry", "precon_contact"] },
] as const;

const WINDOWS = ["7", "30", "90"] as const;

export default async function StudioActivityPage({
  searchParams,
}: {
  searchParams: Promise<{ user?: string; days?: string; kind?: string }>;
}) {
  const session = await requireStudioAccess();
  if (!session || !session.user.isStaff) notFound();

  const params = await searchParams;
  // Keep email / username / id as typed — stripping non-digits made email
  // filters look like a no-op reload.
  const userQuery = (params.user || "").trim().slice(0, 120);
  const days = params.days === "7" || params.days === "90" ? Number(params.days) : 30;
  const filter = FILTERS.find((f) => f.id === params.kind) ?? FILTERS[0];

  let report: StudioActivity | null = null;
  let error: string | null = null;
  try {
    report = await getStudioActivity(session.token, { days, user: userQuery || undefined });
  } catch (err) {
    error = err instanceof ApiError ? err.message : "We couldn't load activity. Refresh to try again.";
  }

  const state = { days: days !== 30 ? days : undefined, user: userQuery || undefined, kind: filter.id || undefined };
  const href = (next: Partial<Record<keyof typeof state, string | number | undefined>>) => hrefWith("/studio/activity", { ...state, ...next });

  const userLabel = report?.userId
    ? `user #${report.userId}${userQuery && !/^\d+$/.test(userQuery) ? ` (${userQuery})` : ""}`
    : userQuery || null;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Workspace"
        title="Activity"
        description={`Views, searches and leads from the last ${days} days${userLabel ? ` for ${userLabel}` : " across the site"}.`}
        actions={
          <SegmentedLinks
            label="Time window"
            value={String(days)}
            items={WINDOWS.map((w) => ({ value: w, label: `${w} days`, href: href({ days: w === "30" ? undefined : w }) }))}
          />
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <SearchForm
          action="/studio/activity"
          name="user"
          value={userQuery}
          placeholder="Filter by user email, username or id"
          label="Filter by user"
          keep={{ days: state.days, kind: state.kind }}
          clearHref={href({ user: undefined })}
          className="min-w-[14rem] flex-1 sm:max-w-sm"
        />
        {userLabel ? (
          <Link
            href={href({ user: undefined })}
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-studio-ink px-3 text-caption font-semibold text-white hover:bg-black"
          >
            <UserRound className="h-3.5 w-3.5" aria-hidden />
            {userLabel}
            <X className="h-3.5 w-3.5 opacity-70" aria-hidden />
            <span className="sr-only">— clear user filter</span>
          </Link>
        ) : null}
      </div>

      {error || !report ? (
        <Banner tone="critical">{error || "We couldn't load activity. Refresh to try again."}</Banner>
      ) : (
        <ActivityBody report={report} days={days} filter={filter} href={href} />
      )}
    </div>
  );
}

function ActivityBody({
  report,
  days,
  filter,
  href,
}: {
  report: StudioActivity;
  days: number;
  filter: (typeof FILTERS)[number];
  href: (next: { days?: string | number; user?: string; kind?: string }) => string;
}) {
  const totalLeads =
    report.leads.inquiries + report.leads.assignmentSubmissions + report.leads.newsletter + report.leads.neighbourAlerts;
  const aiShare = report.searches.count ? Math.round((report.searches.aiCount / report.searches.count) * 100) : 0;
  const timeline = filter.kinds ? report.timeline.filter((row) => (filter.kinds as readonly string[]).includes(row.kind)) : report.timeline;
  const countFor = (f: (typeof FILTERS)[number]) =>
    f.kinds ? report.timeline.filter((row) => (f.kinds as readonly string[]).includes(row.kind)).length : report.timeline.length;

  return (
    <>
      <StatGrid>
        <StatCard label="Inquiries" value={report.leads.inquiries.toLocaleString("en-CA")} icon={MessageSquare} tone="accent" hint={`${totalLeads.toLocaleString("en-CA")} leads in total`} />
        <StatCard label="Assignment submissions" value={report.leads.assignmentSubmissions.toLocaleString("en-CA")} icon={FileSignature} hint="Sellers listing an assignment" href="/studio/assignments" />
        <StatCard label="Newsletter sign-ups" value={report.leads.newsletter.toLocaleString("en-CA")} icon={Mail} hint={`Last ${days} days`} />
        <StatCard label="Neighbour alerts" value={report.leads.neighbourAlerts.toLocaleString("en-CA")} icon={BellRing} hint="Watching nearby sales" />
      </StatGrid>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel title="Top listings" description="Homes people opened most.">
          <RankList
            valueLabel="views"
            rows={report.topListings.map((row, i) => ({
              key: row.listingKey || String(i),
              title: row.address || row.listingKey || EMPTY,
              meta: [row.city, row.listingKey].filter(Boolean).join(" · "),
              value: row.views,
              href: row.listingKey ? `/property/${row.listingKey}` : null,
              external: true,
            }))}
          />
        </Panel>

        <Panel title="Top projects" description="Pre-construction pages and what people clicked.">
          <RankList
            valueLabel="views"
            rows={report.topProjects.map((row, i) => ({
              key: String(row.id ?? i),
              title: row.title || EMPTY,
              meta: (
                <span className="flex gap-2.5">
                  <Metric Icon={LayoutTemplate} value={row.floorPlans} label="floor plan clicks" />
                  <Metric Icon={DollarSign} value={row.pricing} label="pricing clicks" />
                  <Metric Icon={Phone} value={row.contact} label="contact clicks" />
                </span>
              ),
              value: row.views,
              href: row.id ? `/studio/precon/${row.id}` : null,
            }))}
          />
        </Panel>

        <Panel
          title="Searches"
          description={`${report.searches.count.toLocaleString("en-CA")} searches in ${days} days.`}
        >
          <div className="mb-3 rounded-[10px] bg-studio-soft p-3">
            <div className="flex items-center justify-between text-caption">
              <span className="inline-flex items-center gap-1.5 font-semibold text-studio-ink">
                <Sparkles className="h-3.5 w-3.5 text-[#5b3f8c]" aria-hidden />
                Through the assistant
              </span>
              <span className="tabular-nums text-studio-muted">
                {report.searches.aiCount.toLocaleString("en-CA")} · {aiShare}%
              </span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#e9e7e2]" role="img" aria-label={`${aiShare}% of searches used the assistant`}>
              <span className="block h-full bg-[#7b5cb5]" style={{ width: `${aiShare}%` }} />
            </div>
          </div>
          <RankList
            valueLabel="searches"
            rows={report.searches.topQueries.map((row) => ({ key: row.query, title: row.query, value: row.count }))}
          />
        </Panel>
      </div>

      <section className="rounded-studio-card border border-studio-line bg-white shadow-studio">
        <div className="p-4 pb-0 sm:p-5 sm:pb-0">
          <CardHeader
            title={report.userId ? `Timeline for user #${report.userId}` : "Recent activity"}
            description="Every event with its property, price and who did it."
          />
        </div>
        <nav aria-label="Filter events" className="flex gap-1.5 overflow-x-auto px-4 pb-3 pt-3 sm:px-5">
          {FILTERS.map((f) => {
            const active = f.id === filter.id;
            return (
              <Link
                key={f.id || "all"}
                href={href({ kind: f.id || undefined })}
                aria-current={active ? "true" : undefined}
                className={cn(
                  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-caption font-semibold transition-colors",
                  active ? "border-studio-ink bg-studio-ink text-white" : "border-studio-line bg-white text-studio-ink-soft hover:bg-studio-hover",
                )}
              >
                {f.label}
                <span className={cn("tabular-nums", active ? "text-white/70" : "text-studio-subtle")}>{countFor(f)}</span>
              </Link>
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
    </>
  );
}

function Timeline({ rows, days }: { rows: ActivityTimelineItem[]; days: number }) {
  const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });
  const dayLabel = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, weekday: "long", month: "long", day: "numeric" });
  const timeLabel = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, hour: "numeric", minute: "2-digit" });
  const now = requestTime();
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
              const kind = KINDS[row.kind] ?? { ...FALLBACK_KIND, label: row.kind };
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
                        href={hrefWith("/studio/activity", { days: days !== 30 ? days : undefined, user: row.userEmail })}
                        className="mt-0.5 block max-w-[12rem] truncate text-caption font-medium text-studio-ink underline-offset-2 hover:underline"
                        title={`Show only ${row.userEmail}`}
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

/** Server component, rendered once per request: "now" is the request time. */
function requestTime() {
  return new Date();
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

function Panel({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <section className="min-w-0 rounded-studio-card border border-studio-line bg-white p-4 shadow-studio sm:p-5">
      <CardHeader title={title} description={description} />
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Metric({ Icon, value = 0, label }: { Icon: LucideIcon; value?: number; label: string }) {
  return (
    <span className="inline-flex items-center gap-1 tabular-nums" title={`${value} ${label}`}>
      <Icon className="h-3 w-3" aria-hidden />
      {value}
      <span className="sr-only">{label}</span>
    </span>
  );
}
