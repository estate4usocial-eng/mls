"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CalendarClock, CheckCircle2, ExternalLink, Eye, FilePen, FileText, Pencil, Plus } from "lucide-react";
import { ClientPager, FilterTabs, ListEmpty, ListSearch, Thumb } from "@/components/studio/editorial/ListParts";
import { useStudioAccess } from "@/components/studio/StudioAccessProvider";
import { useStudioFeedback } from "@/components/studio/StudioFeedbackProvider";
import { StudioRowMenu, type StudioRowAction } from "@/components/studio/StudioRowMenu";
import { StudioToolbarSelect } from "@/components/studio/StudioSelect";
import { StudioButton, StudioLinkButton } from "@/components/studio/StudioButton";
import { StatusBadge, type StudioTone } from "@/components/studio/ui/Badge";
import { moduleGates, postRowActions } from "@/lib/studio/actionGates";
import { StatCard, StatGrid } from "@/components/studio/ui/StatCard";
import { ConfirmDialog } from "@/components/ui/Dialogs";
import type { StudioPost } from "@/lib/api/studio";
import { useDeletePost } from "@/lib/queries/studio";
import { formatDate, formatRelativeTime } from "@/lib/utils/format";

type StatusFilter = "all" | "published" | "draft" | "scheduled";
type SortKey = "updated" | "title" | "status";

const PAGE_SIZE = 25;

/** A published post dated in the future is scheduled, not yet live. */
function isScheduled(post: StudioPost, now: number): boolean {
  if (post.status !== "published" || !post.publishDate) return false;
  const at = Date.parse(post.publishDate);
  return Number.isFinite(at) && at > now;
}

function statusRank(post: StudioPost, now: number) {
  if (isScheduled(post, now)) return 1;
  if (post.status === "published") return 0;
  return 2;
}

function statusOf(post: StudioPost, now: number): { label: string; tone: StudioTone; filter: StatusFilter } {
  if (isScheduled(post, now)) return { label: "Scheduled", tone: "accent", filter: "scheduled" };
  if (post.status === "published") return { label: "Published", tone: "success", filter: "published" };
  return { label: "Draft", tone: "neutral", filter: "draft" };
}

const FILTER_LABEL: Record<StatusFilter, string> = {
  all: "All",
  published: "Published",
  scheduled: "Scheduled",
  draft: "Draft",
};

export function PostListTable({ posts }: { posts: StudioPost[] }) {
  const feedback = useStudioFeedback();
  const deletePost = useDeletePost();
  // Readers get "Open" instead of "Edit"; Delete and "New post" need their codes.
  const access = useStudioAccess();
  const canAdd = moduleGates(access, "blog").add;
  const canEdit = moduleGates(access, "blog").edit;
  // Captured once so render stays pure; good enough for "is this scheduled?".
  const [now] = useState(() => Date.now());
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [sort, setSort] = useState<SortKey>("updated");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pendingDelete, setPendingDelete] = useState<StudioPost | null>(null);
  const busy = deletePost.isPending;
  const [error, setError] = useState<string | null>(null);

  const counts = useMemo(
    () => ({
      all: posts.length,
      published: posts.filter((p) => p.status === "published" && !isScheduled(p, now)).length,
      draft: posts.filter((p) => p.status === "draft").length,
      scheduled: posts.filter((p) => isScheduled(p, now)).length,
    }),
    [posts, now],
  );

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    const filtered = posts.filter((post) => {
      if (filter === "published" && (post.status !== "published" || isScheduled(post, now))) return false;
      if (filter === "draft" && post.status !== "draft") return false;
      if (filter === "scheduled" && !isScheduled(post, now)) return false;
      if (
        term &&
        !post.title.toLowerCase().includes(term) &&
        !post.slug.toLowerCase().includes(term) &&
        !(post.categoryName || "").toLowerCase().includes(term)
      ) {
        return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sort === "title") return (a.title || "").localeCompare(b.title || "", "en", { sensitivity: "base" });
      if (sort === "status") {
        const byStatus = statusRank(a, now) - statusRank(b, now);
        return byStatus || (a.title || "").localeCompare(b.title || "", "en", { sensitivity: "base" });
      }
      return Date.parse(b.updatedAt || "") - Date.parse(a.updatedAt || "");
    });
  }, [posts, filter, search, sort, now]);

  const totalPages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = visible.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const from = visible.length ? (currentPage - 1) * PAGE_SIZE + 1 : 0;
  const to = Math.min(visible.length, currentPage * PAGE_SIZE);
  const hasFilters = filter !== "all" || Boolean(search.trim());

  function changeFilter(next: StatusFilter) {
    setFilter(next);
    setPage(1);
  }

  function changeSearch(next: string) {
    setSearch(next);
    setPage(1);
  }

  function clearFilters() {
    setFilter("all");
    setSearch("");
    setSort("updated");
    setPage(1);
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setError(null);
    try {
      await deletePost.mutateAsync(pendingDelete.slug);
      setPendingDelete(null);
      feedback.toast("Post deleted.");
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Could not delete the post.";
      setError(message);
      feedback.toast(message, { error: true });
    }
  }

  function actionsFor(post: StudioPost): StudioRowAction[] {
    const live = post.status === "published" && !isScheduled(post, now);
    return postRowActions(access, { live }).map((action): StudioRowAction => {
      if (action === "edit") return { type: "link", label: "Edit", href: editHref(post) };
      if (action === "open") return { type: "link", label: "Open", href: editHref(post) };
      if (action === "preview") return { type: "link", label: "Preview", href: `${editHref(post)}/preview` };
      if (action === "view-live") return { type: "link", label: "View live", href: liveHref(post) };
      return { type: "button", label: "Delete", tone: "danger", onClick: () => setPendingDelete(post) };
    });
  }

  const share = (n: number) => (counts.all ? `${Math.round((n / counts.all) * 100)}% of all posts` : undefined);

  return (
    <div className="space-y-5">
      <StatGrid>
        <StatCard label="All posts" value={counts.all.toLocaleString("en-CA")} icon={FileText} hint="Every status" />
        <StatCard
          label="Published"
          value={counts.published.toLocaleString("en-CA")}
          icon={CheckCircle2}
          tone="accent"
          hint={share(counts.published) ?? "Live on the blog"}
        />
        <StatCard
          label="Scheduled"
          value={counts.scheduled.toLocaleString("en-CA")}
          icon={CalendarClock}
          hint="Go live on their publish date"
        />
        <StatCard
          label="Drafts"
          value={counts.draft.toLocaleString("en-CA")}
          icon={FilePen}
          tone="warning"
          hint="Not visible to visitors"
        />
      </StatGrid>

      <section className="rounded-studio-card border border-studio-line bg-white shadow-studio">
        <div className="border-b border-studio-line px-2 sm:px-3">
          <FilterTabs
            label="Filter by status"
            value={filter}
            onChange={changeFilter}
            items={[
              { value: "all", label: "All", count: counts.all },
              { value: "published", label: "Published", count: counts.published },
              { value: "scheduled", label: "Scheduled", count: counts.scheduled },
              { value: "draft", label: "Draft", count: counts.draft },
            ]}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 p-3 sm:px-4">
          <ListSearch
            value={search}
            onChange={changeSearch}
            placeholder="Search title, slug or category"
            label="Search posts"
            className="min-w-[14rem] flex-1 sm:max-w-md"
          />
          <div className="ml-auto flex items-center gap-2">
            {hasFilters || sort !== "updated" ? (
              <StudioButton variant="ghost" size="sm" onClick={clearFilters}>
                Clear all
              </StudioButton>
            ) : null}
            <StudioToolbarSelect
              label="Sort"
              aria-label="Sort posts"
              value={sort}
              onChange={(next) => setSort(next as SortKey)}
              options={[
                { value: "updated", label: "Recently updated" },
                { value: "title", label: "Title A–Z" },
                { value: "status", label: "Status" },
              ]}
            />
          </div>
        </div>

        {posts.length === 0 ? (
          <ListEmpty
            icon={FileText}
            title="No posts yet"
            className="border-t border-studio-line-soft"
            actions={
              canAdd ? (
                <StudioLinkButton href="/studio/posts/new">
                  <Plus className="h-3.5 w-3.5" aria-hidden />
                  New post
                </StudioLinkButton>
              ) : undefined
            }
          >
            Write your first draft. It stays private until you publish it.
          </ListEmpty>
        ) : visible.length === 0 ? (
          <ListEmpty
            icon={FileText}
            title="No matching posts"
            className="border-t border-studio-line-soft"
            actions={
              <StudioButton variant="secondary" onClick={clearFilters}>
                Clear filters
              </StudioButton>
            }
          >
            {`Nothing ${filter !== "all" ? `${FILTER_LABEL[filter].toLowerCase()} ` : ""}matches${
              search.trim() ? ` “${search.trim()}”` : ""
            }. Try another search or clear the filters.`}
          </ListEmpty>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto border-t border-studio-line-soft md:block">
              <table className="w-full min-w-[48rem] border-collapse text-left text-small">
                <thead>
                  <tr className="bg-studio-soft text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-studio-muted">
                    <th scope="col" className="px-4 py-2.5 font-semibold">Post</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Status</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Category</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Updated</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-semibold">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-studio-line-soft">
                  {pageItems.map((post) => {
                    const status = statusOf(post, now);
                    const live = status.filter === "published";
                    return (
                      <tr key={post.id} className="group relative transition-colors hover:bg-studio-hover/60">
                        <td className="max-w-0 px-4 py-3">
                          <div className="flex items-center gap-3">
                            <Thumb src={post.thumbnailUrl} className="h-11 w-16" icon={FileText} />
                            <div className="min-w-0">
                              <Link
                                href={editHref(post)}
                                className="block truncate font-semibold text-studio-ink after:absolute after:inset-0 hover:underline"
                              >
                                {post.title || "(untitled)"}
                              </Link>
                              <p className="truncate text-caption text-studio-muted">
                                /{post.slug}
                                {post.author ? ` · ${post.author}` : ""}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                          {status.filter === "scheduled" && post.publishDate ? (
                            <span className="mt-1 block text-caption text-studio-muted">{formatDate(post.publishDate)}</span>
                          ) : null}
                        </td>
                        <td className="px-3 py-3">
                          {post.categoryName ? (
                            <span className="inline-flex max-w-[12rem] truncate rounded-full bg-studio-chip px-2.5 py-1 text-caption text-studio-ink-soft">
                              {post.categoryName}
                            </span>
                          ) : (
                            <span className="text-studio-subtle">—</span>
                          )}
                        </td>
                        <td
                          className="whitespace-nowrap px-3 py-3 text-studio-muted"
                          title={post.updatedAt ? formatDate(post.updatedAt) : undefined}
                        >
                          {formatRelativeTime(post.updatedAt)}
                        </td>
                        <td className="relative z-[1] px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            <Link
                              href={editHref(post)}
                              className="hidden h-8 items-center gap-1.5 rounded-lg border border-studio-line bg-white px-2.5 text-caption font-semibold text-studio-ink opacity-0 transition-opacity hover:bg-studio-hover focus-visible:opacity-100 group-hover:opacity-100 lg:inline-flex"
                            >
                              <Pencil className="h-3 w-3" aria-hidden />
                              {canEdit ? "Edit" : "Open"}
                            </Link>
                            <Link
                              href={`${editHref(post)}/preview`}
                              aria-label={`Preview ${post.title || "post"}`}
                              title="Preview"
                              className="grid h-8 w-8 place-items-center rounded-lg text-studio-muted hover:bg-studio-hover hover:text-studio-ink"
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden />
                            </Link>
                            {live ? (
                              <Link
                                href={liveHref(post)}
                                target="_blank"
                                aria-label={`View ${post.title || "post"} on the blog`}
                                title="View live"
                                className="grid h-8 w-8 place-items-center rounded-lg text-studio-muted hover:bg-studio-hover hover:text-studio-ink"
                              >
                                <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                              </Link>
                            ) : null}
                            <StudioRowMenu actions={actionsFor(post)} label={`Actions for ${post.title || "post"}`} />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Phone / small tablet: stacked cards */}
            <ul className="divide-y divide-studio-line-soft border-t border-studio-line-soft md:hidden">
              {pageItems.map((post) => {
                const status = statusOf(post, now);
                return (
                  <li key={post.id} className="relative flex gap-3 p-3">
                    <Thumb src={post.thumbnailUrl} className="h-16 w-20" icon={FileText} />
                    <div className="min-w-0 flex-1">
                      <Link href={editHref(post)} className="block truncate font-semibold text-studio-ink after:absolute after:inset-0">
                        {post.title || "(untitled)"}
                      </Link>
                      <p className="truncate text-caption text-studio-muted">
                        {post.categoryName ? `${post.categoryName} · ` : ""}
                        {formatRelativeTime(post.updatedAt)}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                        {status.filter === "scheduled" && post.publishDate ? (
                          <span className="text-caption text-studio-muted">{formatDate(post.publishDate)}</span>
                        ) : null}
                      </div>
                    </div>
                    <div className="relative z-[1] shrink-0 self-start">
                      <StudioRowMenu actions={actionsFor(post)} label={`Actions for ${post.title || "post"}`} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        {visible.length > 0 ? (
          <div className="flex flex-wrap items-center gap-3 border-t border-studio-line-soft px-4 py-3">
            <p className="text-caption text-studio-muted">
              Showing <span className="font-semibold tabular-nums text-studio-ink">{from}–{to}</span> of{" "}
              <span className="font-semibold tabular-nums text-studio-ink">{visible.length.toLocaleString("en-CA")}</span>
              {filter !== "all" ? ` ${FILTER_LABEL[filter].toLowerCase()}` : ""} post{visible.length === 1 ? "" : "s"}
            </p>
            <div className="ml-auto">
              <ClientPager page={currentPage} totalPages={totalPages} onChange={setPage} />
            </div>
          </div>
        ) : null}
      </section>

      <ConfirmDialog
        open={pendingDelete !== null}
        onClose={() => {
          setPendingDelete(null);
          setError(null);
        }}
        onConfirm={() => void confirmDelete()}
        title="Delete this post?"
        confirmLabel="Delete post"
        tone="danger"
        busy={busy}
        error={error}
      >
        {pendingDelete && (
          <p>
            <strong className="text-studio-ink">{pendingDelete.title || "(untitled)"}</strong> will be permanently deleted.
            {pendingDelete.status === "published" &&
              " It is currently live, so its page will stop working for anyone who has the link."}
          </p>
        )}
      </ConfirmDialog>
    </div>
  );
}

function editHref(post: StudioPost) {
  return `/studio/posts/${encodeURIComponent(post.slug)}`;
}

function liveHref(post: StudioPost) {
  return `/blog/${encodeURIComponent(post.slug)}`;
}
