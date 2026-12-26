import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Bookmark, Eye, Mail, MessageSquare, Phone, Search } from "lucide-react";
import { StudioBack } from "@/components/studio/chrome";
import { StudioLinkButton } from "@/components/studio/StudioButton";
import { SubmissionStatusBadge } from "@/components/studio/assignments/SubmissionStatusBadge";
import { ActivityChart } from "@/components/studio/users/ActivityChart";
import { UserAccountActions } from "@/components/studio/users/AccountActions";
import { RecencyDot, UserAvatar } from "@/components/studio/users/UserAvatar";
import { UserTimeline } from "@/components/studio/users/UserTimeline";
import { formatDateTime, formatDay, recencyTone, timeAgo } from "@/components/studio/users/format";
import { Banner } from "@/components/studio/ui/Banner";
import { StatusBadge } from "@/components/studio/ui/Badge";
import { CardHeader } from "@/components/studio/ui/Card";
import { RankList, SegmentedLinks } from "@/components/studio/ui/ListToolbar";
import { StatCard, StatGrid } from "@/components/studio/ui/StatCard";
import { ApiError } from "@/lib/api/client";
import {
  getDeletionPreview,
  getStudioUser,
  getStudioUserTimeline,
  type DeletionPreview,
  type Ranked,
  type StudioUserProfile,
  type UserTimelinePage,
} from "@/lib/api/studioUsers";
import { userAccountActions } from "@/lib/studio/actionGates";
import { requireStudioPermission } from "@/lib/auth/session";
import { formatPrice, formatPriceCompact } from "@/lib/utils/format";

export const metadata: Metadata = { title: "User activity" };
export const dynamic = "force-dynamic";

const WINDOWS = ["30", "90", "365"] as const;
const PROVIDER_LABEL: Record<string, string> = { google: "Google", facebook: "Facebook", email: "Email & password" };

export default async function StudioUserPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ days?: string }>;
}) {
  const session = await requireStudioPermission("customers.view");
  if (!session) notFound();

  const id = Number.parseInt((await params).id, 10);
  if (!Number.isFinite(id) || id <= 0) notFound();
  const rawDays = (await searchParams).days;
  const days = rawDays === "30" || rawDays === "365" ? Number(rawDays) : 90;

  let profile: StudioUserProfile;
  let timeline: UserTimelinePage;
  try {
    [profile, timeline] = await Promise.all([
      getStudioUser(session.token, id, days),
      getStudioUserTimeline(session.token, id, { limit: 50 }),
    ]);
  } catch (error) {
    if (error instanceof ApiError && error.isNotFound) notFound();
    return (
      <div className="space-y-4">
        <StudioBack href="/studio/users">Users</StudioBack>
        <Banner tone="critical">We couldn&apos;t load this user. Refresh to try again.</Banner>
      </div>
    );
  }

  // Whether this viewer may archive, restore or permanently delete the
  // account, and what it would do. The Owner acts on anyone but themselves and
  // the last Owner; other staff on members only.
  const deletion: DeletionPreview | null = await getDeletionPreview(session.token, id).catch(() => null);

  const { account, stats, interests } = profile;
  const archived = Boolean(account.archivedAt);
  // Hidden unless the viewer holds the code AND the server allows it here.
  const accountActions = deletion
    ? userAccountActions(session.user, { archived }).filter((action) =>
        action === "archive" ? deletion.canArchive : action === "restore" ? deletion.canRestore : deletion.canPermanentlyDelete,
      )
    : [];
  const now = new Date();
  const fmt = (n: number) => n.toLocaleString("en-CA");
  const windowLabel = days === 365 ? "12 months" : `${days} days`;
  const dayHref = (value: string) => `/studio/users/${id}${value === "90" ? "" : `?days=${value}`}`;
  const tone = recencyTone(stats.lastSeenAt, now);

  return (
    <div className="space-y-5">
      <StudioBack href="/studio/users">Users</StudioBack>

      {/* Identity */}
      <section className="rounded-studio-card border border-studio-line bg-white p-4 shadow-studio sm:p-5">
        <div className="flex flex-wrap items-start gap-4">
          <UserAvatar name={account.name} src={account.avatarUrl} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-[1.5rem] font-[650] tracking-[-0.03em] text-studio-ink">{account.name}</h1>
              {archived ? <StatusBadge tone="neutral">Archived {formatDay(account.archivedAt)}</StatusBadge> : null}
              {account.isStaff ? <StatusBadge tone="ink">Staff</StatusBadge> : null}
              <StatusBadge tone={account.emailVerified ? "success" : "warning"}>
                {account.emailVerified ? "Email verified" : "Email not verified"}
              </StatusBadge>
              {account.phone ? (
                <StatusBadge tone={account.phoneVerified ? "success" : "neutral"}>
                  {account.phoneVerified ? "Phone verified" : "Phone not verified"}
                </StatusBadge>
              ) : null}
              {account.crmLinked ? <StatusBadge tone="info">In CRM</StatusBadge> : null}
              {account.deletionScheduledAt ? (
                <StatusBadge tone="danger">Account deleted · erased in 30 days unless they sign in</StatusBadge>
              ) : null}
            </div>
            <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-small text-studio-muted">
              <span>{account.email}</span>
              {account.phone ? <span>{account.phone}</span> : null}
              <span>User #{account.id}</span>
              <span>
                Signs in with {account.providers.map((p) => PROVIDER_LABEL[p] ?? p).join(", ") || "—"}
              </span>
            </p>
            <p className="mt-2 inline-flex items-center gap-2 text-small text-studio-ink">
              <RecencyDot tone={tone} />
              {stats.lastSeenAt ? `Last active ${timeAgo(stats.lastSeenAt, now)}` : "No activity recorded yet"}
              <span className="text-studio-subtle">·</span>
              <span className="text-studio-muted">Joined {formatDay(account.dateJoined)}</span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <StudioLinkButton href={`mailto:${account.email}`} variant="secondary" size="md">
              <Mail className="h-4 w-4" aria-hidden />
              Email
            </StudioLinkButton>
            {account.phone ? (
              <StudioLinkButton href={`tel:${account.phone}`} variant="secondary" size="md">
                <Phone className="h-4 w-4" aria-hidden />
                Call
              </StudioLinkButton>
            ) : null}
            {deletion && accountActions.length > 0 ? (
              <UserAccountActions
                id={account.id}
                name={account.name}
                actions={accountActions}
                variant="buttons"
                preview={deletion}
                afterDelete="list"
              />
            ) : null}
          </div>
        </div>
      </section>

      {archived ? (
        <Banner tone="info">
          This account is archived: they can&apos;t sign in, their listings are hidden from the site and alerts are off.
          Nothing has been deleted.
        </Banner>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-small text-studio-muted">Numbers below cover the last {windowLabel}. Saved items, leads and the timeline are all-time.</p>
        <SegmentedLinks
          label="Time window"
          value={String(days)}
          items={WINDOWS.map((w) => ({ value: w, label: w === "365" ? "12 months" : `${w} days`, href: dayHref(w) }))}
        />
      </div>

      <StatGrid>
        <StatCard label="Listing views" value={fmt(stats.listingViews)} icon={Eye} tone="accent" hint={`${fmt(stats.uniqueListings)} different homes · ${fmt(stats.preconViews)} pre-con pages`} />
        <StatCard label="Searches" value={fmt(stats.searches)} icon={Search} hint={`${fmt(stats.aiQuestions)} assistant questions`} />
        <StatCard label="Saved" value={fmt(stats.favorites + stats.savedSearches + stats.alerts)} icon={Bookmark} hint={`${fmt(stats.favorites)} homes · ${fmt(stats.savedSearches)} searches · ${fmt(stats.alerts)} alerts`} />
        <StatCard label="Leads" value={fmt(stats.inquiries + stats.submissions + stats.preconClicks)} icon={MessageSquare} hint={`${fmt(stats.inquiries)} inquiries · ${fmt(stats.submissions)} listings · ${fmt(stats.preconClicks)} pre-con clicks`} />
      </StatGrid>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Activity per day" description={`${fmt(stats.activeDays)} active days in the last ${windowLabel}.`} className="xl:col-span-2">
          <div className="pt-6">
            <ActivityChart daily={profile.daily} />
          </div>
        </Panel>
        <Panel title="At a glance">
          <dl className="divide-y divide-studio-line-soft text-small">
            <Fact label="Joined">{formatDateTime(account.dateJoined)}</Fact>
            <Fact label="Last sign-in">{formatDateTime(account.lastLogin, "Not recorded yet")}</Fact>
            <Fact label="Last active">{formatDateTime(stats.lastSeenAt, "Never")}</Fact>
            <Fact label="First seen">{formatDateTime(stats.firstSeenAt, "Never")}</Fact>
            <Fact label="Visits">{`${fmt(stats.sessions)} browser sessions`}</Fact>
            <Fact label="Newsletter">
              {profile.newsletter
                ? profile.newsletter.unsubscribedAt
                  ? `Unsubscribed ${formatDay(profile.newsletter.unsubscribedAt)}`
                  : `Subscribed ${formatDay(profile.newsletter.subscribedAt)}`
                : "Not subscribed"}
            </Fact>
          </dl>
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="What they're looking for" description="From the homes they opened and their searches." className="xl:col-span-2">
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <SubHeading>Cities</SubHeading>
              <RankList valueLabel="events" rows={rankRows(interests.cities)} empty="No cities yet." />
            </div>
            <div className="space-y-5">
              <div>
                <SubHeading>Price range</SubHeading>
                {interests.price ? (
                  <div className="rounded-[10px] bg-studio-soft p-3">
                    <p className="text-[1.125rem] font-[650] tabular-nums text-studio-ink">
                      {formatPriceCompact(interests.price.min)} – {formatPriceCompact(interests.price.max)}
                    </p>
                    <p className="text-caption text-studio-muted">
                      Typical {formatPrice(interests.price.median)} · from {fmt(interests.price.sample)} homes viewed
                    </p>
                  </div>
                ) : (
                  <p className="text-small text-studio-muted">No priced homes viewed yet.</p>
                )}
              </div>
              <div>
                <SubHeading>Home types</SubHeading>
                <ChipList items={interests.propertyTypes} />
              </div>
              <div>
                <SubHeading>Bedrooms</SubHeading>
                <ChipList items={interests.beds.map((b) => ({ ...b, label: `${b.label} bed` }))} />
              </div>
              <div>
                <SubHeading>Searched for</SubHeading>
                <ChipList items={interests.topQueries} />
              </div>
            </div>
          </div>
        </Panel>
        <Panel title="Devices & locations" description="Browsers and network addresses they used.">
          {profile.devices.length === 0 ? (
            <p className="text-small text-studio-muted">No devices recorded.</p>
          ) : (
            <ul className="divide-y divide-studio-line-soft text-small">
              {profile.devices.map((d) => (
                <li key={`${d.device}-${d.os}-${d.browser}`} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-studio-ink">
                      {d.device} · {d.os}
                    </span>
                    <span className="block text-caption text-studio-muted">{d.browser}</span>
                  </span>
                  <span className="shrink-0 text-right text-caption text-studio-muted">
                    <span className="block tabular-nums">{fmt(d.events)} events</span>
                    {timeAgo(d.lastSeenAt, now)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {profile.ips.length ? (
            <div className="mt-4 border-t border-studio-line-soft pt-3">
              <SubHeading>IP addresses</SubHeading>
              <ul className="space-y-1 text-caption">
                {profile.ips.map((ip) => (
                  <li key={ip.ip} className="flex justify-between gap-3">
                    <span className="font-mono text-studio-ink-soft">{ip.ip}</span>
                    <span className="text-studio-muted">{timeAgo(ip.lastSeenAt, now)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Most viewed homes" description={`Last ${windowLabel}.`}>
          <RankList
            valueLabel="views"
            empty="No homes viewed in this window."
            rows={profile.topListings.map((row, i) => ({
              key: row.listingKey || String(i),
              title: row.address,
              meta: row.detail,
              value: row.views ?? 0,
              href: row.href,
              external: true,
            }))}
          />
        </Panel>
        <Panel title="Saved homes" description={`${fmt(profile.favorites.length)} on their watch list.`}>
          <ItemList
            empty="No saved homes."
            items={profile.favorites.map((row, i) => ({
              key: row.listingKey || String(i),
              title: row.address,
              href: row.href,
              meta: row.detail,
              aside: `Saved ${formatDay(row.savedAt)}`,
            }))}
          />
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Saved searches" description="With their email alert settings.">
          <ItemList
            empty="No saved searches."
            items={profile.savedSearches.map((row) => ({
              key: String(row.id),
              title: row.name,
              meta: [row.summary, `${fmt(row.lastResultCount)} matches last run`].filter(Boolean).join(" · "),
              aside: row.alertCadence === "off" ? "Alerts off" : row.alertLabel,
              badge: row.alertCadence !== "off" ? "accent" : undefined,
            }))}
          />
        </Panel>
        <Panel title="Neighbour alerts" description="New listings near an address.">
          <ItemList
            empty="No neighbour alerts."
            items={profile.alerts.map((row) => ({
              key: String(row.id),
              title: row.label,
              meta: `Within ${row.radiusKm} km · created ${formatDay(row.createdAt)}${row.lastNotifiedAt ? ` · last emailed ${formatDay(row.lastNotifiedAt)}` : ""}`,
              aside: row.isActive ? "Active" : "Off",
              badge: row.isActive ? "success" : undefined,
            }))}
          />
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Inquiries" description="Messages they sent the team.">
          {profile.inquiries.length === 0 ? (
            <p className="py-6 text-center text-small text-studio-muted">No inquiries.</p>
          ) : (
            <ul className="divide-y divide-studio-line-soft">
              {profile.inquiries.map((row) => (
                <li key={row.id} className="py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    {row.href ? (
                      <Link href={row.href} target="_blank" className="min-w-0 truncate text-small font-semibold text-studio-ink hover:underline">
                        {row.subject}
                      </Link>
                    ) : (
                      <span className="min-w-0 truncate text-small font-semibold text-studio-ink">{row.subject}</span>
                    )}
                    <span className="shrink-0 text-caption text-studio-muted">{formatDateTime(row.createdAt)}</span>
                  </div>
                  <p className="text-caption text-studio-muted">
                    {row.intentLabel}
                    {row.phone ? ` · ${row.phone}` : ""}
                  </p>
                  {row.message ? (
                    <p className="mt-1.5 whitespace-pre-line rounded-lg border-l-2 border-studio-accent bg-studio-soft px-2.5 py-1.5 text-caption text-studio-ink-soft">
                      {row.message}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Listings they submitted" description="Assignments and homes sent for review.">
          {profile.submissions.length === 0 ? (
            <p className="py-6 text-center text-small text-studio-muted">No submissions.</p>
          ) : (
            <ul className="divide-y divide-studio-line-soft">
              {profile.submissions.map((row) => (
                <li key={row.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0">
                    <Link href={`/studio/assignments/${row.id}`} className="block truncate text-small font-semibold text-studio-ink hover:underline">
                      {row.title}
                    </Link>
                    <span className="text-caption text-studio-muted">
                      {row.purposeLabel} · {formatDay(row.submittedAt)}
                    </span>
                  </span>
                  <SubmissionStatusBadge status={row.status} label={row.statusLabel} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <section className="rounded-studio-card border border-studio-line bg-white shadow-studio">
        <div className="p-4 pb-3 sm:p-5 sm:pb-3">
          <CardHeader title="Full timeline" description="Every view, search, save and message, newest first." />
        </div>
        <UserTimeline userId={id} initial={timeline} />
      </section>
    </div>
  );
}

function rankRows(items: Ranked[]) {
  return items.map((item) => ({ key: item.label, title: item.label, value: item.count }));
}

function Panel({
  title,
  description,
  children,
  className,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`min-w-0 rounded-studio-card border border-studio-line bg-white p-4 shadow-studio sm:p-5 ${className ?? ""}`}>
      <CardHeader title={title} description={description} />
      <div className="mt-3">{children}</div>
    </section>
  );
}

function SubHeading({ children }: { children: ReactNode }) {
  return <p className="mb-2 text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-studio-muted">{children}</p>;
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <dt className="text-studio-muted">{label}</dt>
      <dd className="text-right font-medium text-studio-ink">{children}</dd>
    </div>
  );
}

function ChipList({ items }: { items: Ranked[] }) {
  if (!items.length) return <p className="text-small text-studio-muted">Nothing yet.</p>;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <li key={item.label} className="inline-flex items-center gap-1.5 rounded-full bg-studio-chip px-2.5 py-1 text-caption text-studio-ink-soft">
          {item.label}
          <span className="tabular-nums text-studio-subtle">{item.count}</span>
        </li>
      ))}
    </ul>
  );
}

function ItemList({
  items,
  empty,
}: {
  items: Array<{ key: string; title: string; href?: string | null; meta?: string; aside?: string; badge?: "accent" | "success" }>;
  empty: string;
}) {
  if (!items.length) return <p className="py-6 text-center text-small text-studio-muted">{empty}</p>;
  return (
    <ul className="max-h-[22rem] divide-y divide-studio-line-soft overflow-y-auto">
      {items.map((item) => (
        <li key={item.key} className="flex items-center justify-between gap-3 py-2.5">
          <span className="min-w-0">
            {item.href ? (
              <Link href={item.href} target="_blank" className="block truncate text-small font-semibold text-studio-ink hover:underline">
                {item.title}
              </Link>
            ) : (
              <span className="block truncate text-small font-semibold text-studio-ink">{item.title}</span>
            )}
            {item.meta ? <span className="line-clamp-1 text-caption text-studio-muted">{item.meta}</span> : null}
          </span>
          {item.aside ? (
            item.badge ? (
              <StatusBadge tone={item.badge}>{item.aside}</StatusBadge>
            ) : (
              <span className="shrink-0 text-caption text-studio-muted">{item.aside}</span>
            )
          ) : null}
        </li>
      ))}
    </ul>
  );
}
