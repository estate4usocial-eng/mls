import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowRight,
  BadgeDollarSign,
  Building2,
  ClipboardCheck,
  Megaphone,
  Inbox,
  LayoutTemplate,
  PanelBottom,
  PanelTop,
  PenLine,
  Repeat,
  Search,
  MessageSquareQuote,
  Share2,
  Star,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { Card, CardHeader, LinkButton, PageHeader, StatCard, StatGrid, StatusBadge } from "@/components/studio/ui";
import { apiFetch } from "@/lib/api/client";
import type { SponsoredStudioBody } from "@/lib/api/sponsored";
import { listStudioPosts, type StudioPost } from "@/lib/api/studio";
import { getStudioActivity, type StudioActivity } from "@/lib/api/studioActivity";
import { listReviewQueue, listStudioPrecon } from "@/lib/api/studioAdmin";
import { can } from "@/lib/auth/permissions";
import { requireStudioAccess } from "@/lib/auth/session";
import { formatNumber } from "@/lib/utils/format";

export const metadata: Metadata = { title: "Overview" };
export const dynamic = "force-dynamic";

const KIND_LABELS: Record<string, string> = {
  listing_view: "Listing view",
  precon_view: "Pre-con view",
  precon_floor_plans: "Floor plans",
  precon_pricing: "Pricing",
  precon_contact: "Contact",
  search: "Search",
  ai_assist: "Assistant",
  inquiry: "Inquiry",
};

function settled<T>(result: PromiseSettledResult<T>): T | null {
  return result.status === "fulfilled" ? result.value : null;
}

function count(value: number | null | undefined) {
  return value == null ? "—" : formatNumber(value);
}

function relativeTime(iso: string | null | undefined) {
  if (!iso) return "";
  const diff = Date.now() - Date.parse(iso);
  if (!Number.isFinite(diff)) return "";
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return days < 30 ? `${days}d ago` : new Date(iso).toLocaleDateString("en-CA");
}

const PIN_SHORTCUTS = [
  { href: "/studio/featured", label: "Featured homes", icon: Star },
  { href: "/studio/pins/new-assignments", label: "New assignments", icon: Repeat },
  { href: "/studio/high-return", label: "High return", icon: TrendingUp },
  { href: "/studio/pins/sold-below", label: "Sold below last purchase", icon: TrendingDown },
  { href: "/studio/pins/profitable", label: "Profitable investments", icon: BadgeDollarSign },
];

const SITE_SHORTCUTS = [
  { href: "/studio/site", label: "Homepage", icon: LayoutTemplate },
  { href: "/studio/site/header", label: "Header and menu", icon: PanelTop },
  { href: "/studio/site/footer", label: "Footer", icon: PanelBottom },
  { href: "/studio/site/contact", label: "Socials and contact", icon: Share2 },
  { href: "/studio/site/testimonials", label: "Testimonials", icon: MessageSquareQuote },
  { href: "/studio/site/seo", label: "Search and sharing", icon: Search },
];

/** Admin landing page: what needs attention, and the shortest path to it. */
export default async function StudioOverviewPage() {
  const session = await requireStudioAccess();
  if (!session) notFound();
  const { token, user } = session;
  // Each panel shows only for the permission behind its screen, and its data
  // is only fetched then (the backend would refuse the rest anyway).
  const show = {
    posts: can(user, "blog.view"),
    precon: can(user, "precon.view"),
    sponsored: can(user, "promotions.view"),
    queue: can(user, "submissions.view"),
    activity: can(user, "dashboard.view"),
    pins: can(user, "listings.view"),
    site: can(user, "site_content.view"),
  };

  const none = Promise.resolve(null);
  const [postsR, preconPubR, preconDraftR, listingsR, queueR, activityR] = await Promise.allSettled([
    show.posts ? listStudioPosts(token) : Promise.resolve([] as StudioPost[]),
    show.precon ? listStudioPrecon(token, { status: "publish", pageSize: 1 }) : none,
    show.precon ? listStudioPrecon(token, { status: "draft", pageSize: 1 }) : none,
    show.sponsored ? apiFetch<SponsoredStudioBody>("/api/home/studio/sponsored/", { token }) : none,
    show.queue ? listReviewQueue(token, { queue: "open" }) : none,
    show.activity ? getStudioActivity(token, { days: 7 }) : none,
  ]);
  const showTiles = show.precon || show.sponsored || show.queue || show.activity;

  const posts: StudioPost[] = settled(postsR) ?? [];
  const drafts = posts.filter((post) => post.status === "draft");
  const preconPublished = settled(preconPubR)?.count;
  const preconDrafts = settled(preconDraftR)?.count;
  const sponsored = settled(listingsR)?.preview.count;
  const queue = settled(queueR);
  const pending = queue ? queue.counts.open : null;
  const activity: StudioActivity | null = settled(activityR);
  const leads = activity
    ? activity.leads.inquiries + activity.leads.assignmentSubmissions + activity.leads.neighbourAlerts
    : null;

  const name = user.email.split("@")[0] || "there";
  const quickActions = [
    can(user, "precon.add") && { href: "/studio/precon/new", label: "New pre-con project" },
    can(user, "promotions.edit") && { href: "/studio/sponsored", label: "Choose sponsored listings" },
    can(user, "blog.add") && { href: "/studio/posts/new", label: "Write a blog post" },
    can(user, "listings.edit") && { href: "/studio/featured", label: "Pin homepage cards" },
    can(user, "team.add") && { href: "/studio/security/team?add=1", label: "Add a team member" },
    can(user, "audit.view") && { href: "/studio/security/audit", label: "Review the audit log" },
  ].filter((item): item is { href: string; label: string } => Boolean(item));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Admin console"
        title={`Welcome back, ${name}`}
        description="Here's what needs your attention across listings, content, and the public site."
        actions={
          <>
            {can(user, "precon.add") ? (
              <LinkButton href="/studio/precon/new" variant="primary" size="md">
                + New pre-con project
              </LinkButton>
            ) : null}
            {can(user, "blog.add") ? (
              <LinkButton href="/studio/posts/new" variant="secondary" size="md">
                New blog post
              </LinkButton>
            ) : null}
          </>
        }
      />

      {showTiles ? (
        <StatGrid>
          {show.precon ? (
            <StatCard
              label="Pre-construction"
              value={count(preconPublished)}
              hint={preconDrafts != null ? `${formatNumber(preconDrafts)} in draft` : "Published projects"}
              icon={Building2}
              tone="accent"
              href="/studio/precon"
            />
          ) : null}
          {show.sponsored ? (
            <StatCard
              label="Sponsored listings"
              value={count(sponsored)}
              hint="Showing on the site"
              icon={Megaphone}
              href="/studio/sponsored"
            />
          ) : null}
          {show.queue ? (
            <StatCard
              label="Review queue"
              value={count(pending)}
              hint={pending ? "Submissions waiting" : "All caught up"}
              icon={ClipboardCheck}
              tone={pending ? "warning" : "default"}
              href="/studio/assignments"
            />
          ) : null}
          {show.activity ? (
            <StatCard
              label="Leads · 7 days"
              value={count(leads)}
              hint="Inquiries, submissions, alerts"
              icon={Inbox}
              href="/studio/activity?days=7"
            />
          ) : null}
        </StatGrid>
      ) : show.posts ? (
        <StatGrid className="xl:grid-cols-2">
          <StatCard label="Published posts" value={formatNumber(posts.length - drafts.length)} icon={PenLine} href="/studio/posts" />
          <StatCard label="Drafts" value={formatNumber(drafts.length)} icon={PenLine} tone="accent" href="/studio/posts" />
        </StatGrid>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          {/* Recent posts */}
          {show.posts ? (
            <Card>
              <CardHeader
                title="Recent posts"
                description={drafts.length ? `${drafts.length} draft${drafts.length === 1 ? "" : "s"} not yet published.` : "Latest edits first."}
                actions={
                  <Link href="/studio/posts" className="inline-flex items-center gap-1 text-caption font-semibold text-studio-ink hover:underline">
                    All posts <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                }
              />
              {posts.length ? (
                <ul className="mt-4 divide-y divide-studio-line-soft">
                  {posts.slice(0, 6).map((post) => (
                    <li key={post.id}>
                      <Link
                        href={`/studio/posts/${encodeURIComponent(post.slug)}`}
                        className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-3 hover:bg-studio-hover"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-small font-semibold text-studio-ink">{post.title || "Untitled"}</span>
                          <span className="block truncate text-caption text-studio-muted">
                            {[post.categoryName, relativeTime(post.updatedAt)].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                        <StatusBadge tone={post.status === "published" ? "success" : "neutral"}>
                          {post.status === "published" ? "Published" : "Draft"}
                        </StatusBadge>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 text-small text-studio-muted">
                  {postsR.status === "rejected" ? "We couldn't load posts." : "No posts yet."}
                </p>
              )}
            </Card>
          ) : null}

          {/* Recent activity */}
          {show.activity ? (
            <Card>
              <CardHeader
                title="Recent activity"
                description="Views, searches, and leads from the last 7 days."
                actions={
                  <Link href="/studio/activity" className="inline-flex items-center gap-1 text-caption font-semibold text-studio-ink hover:underline">
                    Full report <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                }
              />
              {activity?.timeline.length ? (
                <ol className="mt-4 space-y-0">
                  {activity.timeline.slice(0, 8).map((item, index) => (
                    <li key={`${item.at}-${index}`} className="relative flex gap-3 pb-4 last:pb-0">
                      <span className="relative flex flex-col items-center" aria-hidden>
                        <span className="mt-1.5 h-2 w-2 rounded-full bg-studio-accent" />
                        {index < Math.min(activity.timeline.length, 8) - 1 ? (
                          <span className="mt-1 w-px flex-1 bg-studio-line" />
                        ) : null}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-baseline gap-x-2">
                          <span className="text-caption font-semibold text-studio-accent-dark">
                            {KIND_LABELS[item.kind] ?? item.kind}
                          </span>
                          <span className="text-[0.6875rem] text-studio-subtle">{relativeTime(item.at)}</span>
                        </span>
                        <span className="block truncate text-small font-medium text-studio-ink">{item.label}</span>
                        {item.detail ? <span className="block truncate text-caption text-studio-muted">{item.detail}</span> : null}
                      </span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-4 text-small text-studio-muted">
                  {activityR.status === "rejected" ? "We couldn't load activity." : "No activity in the last 7 days."}
                </p>
              )}
            </Card>
          ) : null}
        </div>

        <div className="min-w-0 space-y-6">
          {show.queue && pending ? (
            <Card className="border-[#ecdcb4] bg-studio-warning-soft">
              <CardHeader
                title={`${formatNumber(pending)} submission${pending === 1 ? "" : "s"} to review`}
                description="Submitters are emailed when you approve, reject, or ask for changes."
              />
              <LinkButton href="/studio/assignments" variant="primary" size="md" className="mt-4" block>
                Open review queue
              </LinkButton>
            </Card>
          ) : null}

          {quickActions.length ? (
            <Card>
              <CardHeader title="Quick actions" headingLevel={3} />
              <div className="mt-3 grid grid-cols-1 gap-2 min-[480px]:grid-cols-2 xl:grid-cols-1">
                {quickActions.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="flex min-h-10 items-center justify-between gap-2 rounded-lg border border-studio-line px-3 py-2.5 text-small font-semibold text-studio-ink transition-colors hover:border-studio-input hover:bg-studio-accent-soft"
                  >
                    {item.label}
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-studio-muted" aria-hidden />
                  </Link>
                ))}
              </div>
            </Card>
          ) : null}

          {show.pins ? (
            <Card>
              <CardHeader
                title="Homepage pins"
                description="Pinned cards lead each rail, ahead of the automatic ranking."
                headingLevel={3}
              />
              <ul className="mt-3 space-y-0.5">
                {PIN_SHORTCUTS.map(({ href, label, icon: Icon }) => (
                  <li key={href}>
                    <Link
                      href={href}
                      className="-mx-1 flex min-h-10 items-center gap-2.5 rounded-lg px-2 py-2 text-small text-studio-ink-soft hover:bg-studio-accent-soft hover:text-studio-ink"
                    >
                      <Icon className="h-4 w-4 shrink-0 text-studio-accent-dark" aria-hidden />
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          {show.site ? (
            <Card>
              <CardHeader title="Public site" description="Edit what visitors see." headingLevel={3} />
              <ul className="mt-3 space-y-0.5">
                {SITE_SHORTCUTS.map(({ href, label, icon: Icon }) => (
                  <li key={href}>
                    <Link
                      href={href}
                      className="-mx-1 flex min-h-10 items-center gap-2.5 rounded-lg px-2 py-2 text-small text-studio-ink-soft hover:bg-studio-accent-soft hover:text-studio-ink"
                    >
                      <Icon className="h-4 w-4 shrink-0 text-studio-subtle" aria-hidden />
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          {show.activity && activity?.searches.topQueries.length ? (
            <Card>
              <CardHeader title="Top searches" description="Last 7 days" headingLevel={3} />
              <ul className="mt-3 space-y-2">
                {activity.searches.topQueries.slice(0, 6).map((row) => (
                  <li key={row.query} className="flex items-center justify-between gap-3 text-small">
                    <span className="min-w-0 truncate text-studio-ink">{row.query}</span>
                    <span className="shrink-0 rounded-full bg-studio-chip px-2 py-0.5 text-caption font-semibold tabular-nums text-studio-ink-soft">
                      {formatNumber(row.count)}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
