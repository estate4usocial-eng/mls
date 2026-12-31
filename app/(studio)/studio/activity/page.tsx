import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  BellRing,
  DollarSign,
  FileSignature,
  LayoutTemplate,
  Mail,
  MessageSquare,
  Phone,
  Sparkles,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { ActivityTimelineSection } from "@/components/studio/activity/ActivityTimeline";
import { ACTIVITY_FILTERS as FILTERS } from "@/components/studio/activity/kinds";
import { Banner } from "@/components/studio/ui/Banner";
import { CardHeader } from "@/components/studio/ui/Card";
import { PageHeader } from "@/components/studio/ui/PageHeader";
import { StatCard, StatGrid } from "@/components/studio/ui/StatCard";
import { RankList, SearchForm, SegmentedLinks, hrefWith } from "@/components/studio/ui/ListToolbar";
import { ApiError } from "@/lib/api/client";
import { getStudioActivity, type StudioActivity } from "@/lib/api/studioActivity";
import { requireStudioPermission } from "@/lib/auth/session";
import { EMPTY } from "@/lib/utils/format";
import { propertyPath } from "@/lib/seo/urls";

export const metadata: Metadata = { title: "Activity" };
export const dynamic = "force-dynamic";



const WINDOWS = ["7", "30", "90"] as const;

export default async function StudioActivityPage({
  searchParams,
}: {
  searchParams: Promise<{ user?: string; days?: string; kind?: string }>;
}) {
  const session = await requireStudioPermission("dashboard.view");
  if (!session) notFound();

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
        <ActivityBody report={report} days={days} filter={filter} />
      )}
    </div>
  );
}

function ActivityBody({
  report,
  days,
  filter,
}: {
  report: StudioActivity;
  days: number;
  filter: (typeof FILTERS)[number];
}) {
  const totalLeads =
    report.leads.inquiries + report.leads.assignmentSubmissions + report.leads.newsletter + report.leads.neighbourAlerts;
  const aiShare = report.searches.count ? Math.round((report.searches.aiCount / report.searches.count) * 100) : 0;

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
              href: row.listingKey ? propertyPath(row.listingKey, row.address, row.city) : null,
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

      <ActivityTimelineSection rows={report.timeline} days={days} userId={report.userId} initialKind={filter.id} />
    </>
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
