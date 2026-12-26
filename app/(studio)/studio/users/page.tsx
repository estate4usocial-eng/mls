import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Activity, MessageSquare, UserPlus, Users } from "lucide-react";
import { UserAccountActions } from "@/components/studio/users/AccountActions";
import { ExportUsersButton } from "@/components/studio/users/ExportUsersButton";
import { StudioNavSelect } from "@/components/studio/StudioNavSelect";
import { Banner } from "@/components/studio/ui/Banner";
import { StatusBadge } from "@/components/studio/ui/Badge";
import { SearchForm, SegmentedLinks, StatusTabs, hrefWith } from "@/components/studio/ui/ListToolbar";
import { PageHeader } from "@/components/studio/ui/PageHeader";
import { StatCard, StatGrid } from "@/components/studio/ui/StatCard";
import { RecencyDot, UserAvatar } from "@/components/studio/users/UserAvatar";
import { formatDay, recencyTone, timeAgo } from "@/components/studio/users/format";
import { Pagination } from "@/components/ui/Pagination";
import { ApiError } from "@/lib/api/client";
import {
  listStudioUsers,
  type StudioUserDirectory,
  type UserSegment,
  type UserSort,
  type UserStatus,
} from "@/lib/api/studioUsers";
import { userAccountActions, userDirectoryControls } from "@/lib/studio/actionGates";
import { requireStudioPermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Users" };
export const dynamic = "force-dynamic";

const SEGMENTS: Array<{ value: UserSegment; label: string }> = [
  { value: "", label: "All users" },
  { value: "active7", label: "Active this week" },
  { value: "new7", label: "New this week" },
  { value: "leads", label: "Sent an inquiry" },
  { value: "dormant", label: "Inactive 30+ days" },
];

const SORTS: Array<{ value: UserSort; label: string }> = [
  { value: "recent", label: "Last active" },
  { value: "views", label: "Most views (30 days)" },
  { value: "login", label: "Last sign-in" },
  { value: "joined", label: "Newest accounts" },
];

type Search = { q?: string; sort?: string; segment?: string; status?: string; page?: string };

export default async function StudioUsersPage({ searchParams }: { searchParams: Promise<Search> }) {
  const session = await requireStudioPermission("customers.view");
  if (!session) notFound();

  const params = await searchParams;
  const q = (params.q || "").trim().slice(0, 120);
  const sort = (SORTS.find((s) => s.value === params.sort)?.value ?? "recent") as UserSort;
  const segment = (SEGMENTS.find((s) => s.value === params.segment)?.value ?? "") as UserSegment;
  // Archived accounts are hidden unless asked for.
  const status: UserStatus = params.status === "archived" ? "archived" : "active";
  const page = Math.max(1, Number.parseInt(params.page || "1", 10) || 1);

  let data: StudioUserDirectory | null = null;
  let error: string | null = null;
  try {
    data = await listStudioUsers(session.token, { q, sort, segment, status, page });
  } catch (err) {
    error =
      err instanceof ApiError && err.isNotFound
        ? "User tracking isn't available on the server yet. Deploy the latest backend to turn it on."
        : "We couldn't load users. Refresh to try again.";
  }

  const state = {
    status: status === "archived" ? status : undefined,
    q: q || undefined,
    sort: sort !== "recent" ? sort : undefined,
    segment: segment || undefined,
  };
  const controls = userDirectoryControls(session.user);
  // The row menu column shows only to viewers who may archive or delete.
  const showRowMenu = controls.archive || controls.permanentDelete;
  const href = (next: Partial<Record<keyof typeof state | "page", string | number | undefined>>) =>
    hrefWith("/studio/users", { ...state, ...next });
  // Same filters as the list; the export covers every page, not just this one.
  const exportHref = hrefWith("/api/studio/users/export", state);
  const now = new Date();
  const fmt = (n: number) => n.toLocaleString("en-CA");

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Workspace"
        title="Users"
        description="Everyone with an account: when they were last on the site, what they looked at, and the leads they sent."
        actions={
          data && data.count > 0 && controls.export ? (
            <ExportUsersButton href={exportHref} filtered={Boolean(q || segment || state.status)} />
          ) : undefined
        }
      />

      {data ? (
        <StatGrid>
          <StatCard label="Accounts" value={fmt(data.summary.total)} icon={Users} hint={`${fmt(data.summary.new7d)} joined this week`} href={href({ segment: undefined, page: undefined })} />
          <StatCard label="Active this week" value={fmt(data.summary.active7d)} icon={Activity} tone="accent" hint={`${fmt(data.summary.active30d)} in the last 30 days`} href={href({ segment: "active7", page: undefined })} />
          <StatCard label="New this week" value={fmt(data.summary.new7d)} icon={UserPlus} hint="Signed up in 7 days" href={href({ segment: "new7", page: undefined })} />
          <StatCard label="Sent an inquiry" value={fmt(data.summary.withLeads)} icon={MessageSquare} hint="Signed-in users with a lead" href={href({ segment: "leads", page: undefined })} />
        </StatGrid>
      ) : null}

      <section className="rounded-studio-card border border-studio-line bg-white shadow-studio">
        <div className="border-b border-studio-line px-2 sm:px-3">
          <StatusTabs
            label="User segments"
            value={segment}
            hrefFor={(value) => href({ segment: value || undefined, page: undefined })}
            items={SEGMENTS.map((s) => ({ value: s.value, label: s.label }))}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 p-3 sm:px-4">
          <SearchForm
            action="/studio/users"
            value={q}
            placeholder="Name, email, phone or id"
            label="Search users"
            keep={{ sort: state.sort, segment: state.segment, status: state.status }}
            clearHref={href({ q: undefined, page: undefined })}
            className="min-w-[14rem] flex-1 sm:max-w-md"
          />
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <SegmentedLinks
              label="Account status"
              value={status}
              items={[
                { value: "active", label: "Active", href: href({ status: undefined, page: undefined }) },
                {
                  value: "archived",
                  label: data && data.summary.archived > 0 ? `Archived · ${fmt(data.summary.archived)}` : "Archived",
                  href: href({ status: "archived", page: undefined }),
                },
              ]}
            />
            <StudioNavSelect
              label="Sort"
              name="sort"
              value={sort}
              pathname="/studio/users"
              keep={{ q: state.q, segment: state.segment, status: state.status }}
              options={SORTS}
              allowEmpty={false}
            />
          </div>
        </div>

        {error || !data ? (
          <div className="p-4 pt-0">
            <Banner tone="critical">{error || "We couldn't load users."}</Banner>
          </div>
        ) : data.results.length === 0 ? (
          <p className="border-t border-studio-line-soft px-5 py-14 text-center text-small text-studio-muted">
            {q
              ? `No users match “${q}”.`
              : status === "archived"
                ? "No archived accounts."
                : "No users in this segment yet."}
          </p>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto border-t border-studio-line-soft md:block">
              <table className="w-full min-w-[56rem] border-collapse text-left text-small">
                <thead>
                  <tr className="bg-studio-soft text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-studio-muted">
                    <th scope="col" className="px-4 py-2.5 font-semibold">User</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Last active</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Last sign-in</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-semibold">Views · 30d</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-semibold">Searches · 30d</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-semibold">Saved</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-semibold">Inquiries</th>
                    <th scope="col" className="px-4 py-2.5 font-semibold">{status === "archived" ? "Archived" : "Joined"}</th>
                    {showRowMenu ? (
                      <th scope="col" className="w-12 px-2 py-2.5">
                        <span className="sr-only">Actions</span>
                      </th>
                    ) : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-studio-line-soft">
                  {data.results.map((user) => (
                    <tr key={user.id} className="group relative transition-colors hover:bg-studio-hover/60">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <UserAvatar name={user.name} src={user.avatarUrl} />
                          <div className="min-w-0">
                            <Link
                              href={`/studio/users/${user.id}`}
                              className="block max-w-[16rem] truncate font-semibold text-studio-ink after:absolute after:inset-0 hover:underline"
                            >
                              {user.name}
                            </Link>
                            <p className="max-w-[16rem] truncate text-caption text-studio-muted">
                              {user.email}
                              {user.phone ? ` · ${user.phone}` : ""}
                            </p>
                          </div>
                          {user.isStaff ? <StatusBadge tone="ink">Staff</StatusBadge> : null}
                          {!user.emailVerified ? <StatusBadge tone="warning">Unverified</StatusBadge> : null}
                          {user.deletionScheduledAt ? <StatusBadge tone="danger">Deleting</StatusBadge> : null}
                          {user.archivedAt ? <StatusBadge tone="neutral">Archived</StatusBadge> : null}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <span className="inline-flex items-center gap-2 whitespace-nowrap text-studio-ink">
                          <RecencyDot tone={recencyTone(user.lastActiveAt, now)} />
                          {timeAgo(user.lastActiveAt, now)}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-studio-muted">{timeAgo(user.lastLogin, now, "—")}</td>
                      <td className="px-3 py-3 text-right font-semibold tabular-nums text-studio-ink">{fmt(user.views30d)}</td>
                      <td className="px-3 py-3 text-right tabular-nums text-studio-ink-soft">{fmt(user.searches30d)}</td>
                      <td className="px-3 py-3 text-right tabular-nums text-studio-ink-soft" title={`${user.favoritesTotal} homes · ${user.savedSearchesTotal} searches`}>
                        {fmt(user.favoritesTotal + user.savedSearchesTotal)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {user.inquiriesTotal ? (
                          <span className="font-semibold text-studio-success">{fmt(user.inquiriesTotal)}</span>
                        ) : (
                          <span className="text-studio-subtle">0</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-studio-muted">
                        {formatDay(status === "archived" ? user.archivedAt : user.dateJoined)}
                      </td>
                      {showRowMenu ? (
                        <td className="relative z-10 px-2 py-3">
                          <UserAccountActions
                            id={user.id}
                            name={user.name}
                            actions={userAccountActions(session.user, { archived: Boolean(user.archivedAt) })}
                            variant="menu"
                          />
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <ul className="divide-y divide-studio-line-soft border-t border-studio-line-soft md:hidden">
              {data.results.map((user) => (
                <li key={user.id} className="relative px-4 py-3">
                  <div className="flex items-center gap-3">
                    <UserAvatar name={user.name} src={user.avatarUrl} />
                    <div className="min-w-0 flex-1">
                      <Link href={`/studio/users/${user.id}`} className="block truncate font-semibold text-studio-ink after:absolute after:inset-0">
                        {user.name}
                      </Link>
                      <p className="truncate text-caption text-studio-muted">{user.email}</p>
                    </div>
                    {user.archivedAt ? <StatusBadge tone="neutral">Archived</StatusBadge> : null}
                    {showRowMenu ? (
                      <div className="relative z-10">
                        <UserAccountActions
                          id={user.id}
                          name={user.name}
                          actions={userAccountActions(session.user, { archived: Boolean(user.archivedAt) })}
                          variant="menu"
                        />
                      </div>
                    ) : null}
                  </div>
                  <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-studio-muted">
                    <span className="inline-flex items-center gap-1.5 text-studio-ink">
                      <RecencyDot tone={recencyTone(user.lastActiveAt, now)} />
                      {timeAgo(user.lastActiveAt, now)}
                    </span>
                    <span className="tabular-nums">{fmt(user.views30d)} views</span>
                    <span className="tabular-nums">{fmt(user.favoritesTotal + user.savedSearchesTotal)} saved</span>
                    {user.inquiriesTotal ? <span className="font-semibold text-studio-success">{fmt(user.inquiriesTotal)} inquiries</span> : null}
                  </p>
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap items-center gap-3 border-t border-studio-line-soft px-4 py-3">
              <p className="text-caption text-studio-muted">
                <span className="font-semibold tabular-nums text-studio-ink">{fmt(data.count)}</span> {data.count === 1 ? "user" : "users"}
              </p>
              {data.pageCount > 1 ? (
                <div className="ml-auto">
                  <Pagination page={page} totalPages={data.pageCount} buildHref={(next) => href({ page: next > 1 ? next : undefined })} />
                </div>
              ) : null}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
