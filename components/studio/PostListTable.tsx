"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  StudioEmpty,
  StudioFilterChip,
  StudioSegment,
  segmentItem,
  studioSearch,
  studioTable,
  studioTableWrap,
  studioTd,
  studioTh,
  studioTr,
} from "@/components/studio/chrome";
import { useStudioFeedback } from "@/components/studio/StudioPolarisProvider";
import { StudioStatusDot } from "@/components/studio/StudioPills";
import { StudioMetaTag, StudioRowMenu } from "@/components/studio/StudioRowMenu";
import { LinkButton } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialogs";
import type { StudioPost } from "@/lib/api/studio";
import { useDeletePost } from "@/lib/queries/studio";
import { cn } from "@/lib/utils/cn";
import { formatRelativeTime } from "@/lib/utils/format";

type StatusFilter = "all" | "published" | "draft" | "scheduled";
type SortKey = "updated" | "title" | "status";

/** A published post dated in the future is scheduled, not yet live. */
function isScheduled(post: StudioPost): boolean {
  if (post.status !== "published" || !post.publishDate) return false;
  const at = Date.parse(post.publishDate);
  return Number.isFinite(at) && at > Date.now();
}

function statusRank(post: StudioPost) {
  if (isScheduled(post)) return 1;
  if (post.status === "published") return 0;
  return 2;
}

export function PostListTable({ posts }: { posts: StudioPost[] }) {
  const feedback = useStudioFeedback();
  const deletePost = useDeletePost();
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [sort, setSort] = useState<SortKey>("updated");
  const [search, setSearch] = useState("");
  const [pendingDelete, setPendingDelete] = useState<StudioPost | null>(null);
  const busy = deletePost.isPending;
  const [error, setError] = useState<string | null>(null);

  const counts = useMemo(
    () => ({
      all: posts.length,
      published: posts.filter((p) => p.status === "published" && !isScheduled(p)).length,
      draft: posts.filter((p) => p.status === "draft").length,
      scheduled: posts.filter(isScheduled).length,
    }),
    [posts],
  );

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    const filtered = posts.filter((post) => {
      if (filter === "published" && (post.status !== "published" || isScheduled(post))) return false;
      if (filter === "draft" && post.status !== "draft") return false;
      if (filter === "scheduled" && !isScheduled(post)) return false;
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
        const byStatus = statusRank(a) - statusRank(b);
        return byStatus || (a.title || "").localeCompare(b.title || "", "en", { sensitivity: "base" });
      }
      return Date.parse(b.updatedAt || "") - Date.parse(a.updatedAt || "");
    });
  }, [posts, filter, search, sort]);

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

  if (posts.length === 0) {
    return (
      <StudioEmpty
        title="No posts yet"
        action={
          <LinkButton href="/studio/new" size="sm">
            New post
          </LinkButton>
        }
      >
        Write your first article. It starts as a draft, so nothing goes live until you publish it.
      </StudioEmpty>
    );
  }

  const hasFilters = filter !== "all" || Boolean(search.trim()) || sort !== "updated";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <StudioSegment label="Post status">
          {(
            [
              ["all", `All ${counts.all}`],
              ["published", `Published ${counts.published}`],
              ["scheduled", `Scheduled ${counts.scheduled}`],
              ["draft", `Draft ${counts.draft}`],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              className={segmentItem(filter === value)}
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
            >
              {label}
            </button>
          ))}
        </StudioSegment>

        <label className="inline-flex h-8 items-center gap-1.5 rounded-full border border-dashed border-[#c9cccf] bg-white px-2.5 text-caption font-medium text-[#202223]">
          <span className="text-[#6d7175]">Sort</span>
          <select
            aria-label="Sort posts"
            value={sort}
            onChange={(event) => setSort(event.target.value as SortKey)}
            className="bg-transparent focus:outline-none"
          >
            <option value="updated">Recently updated</option>
            <option value="title">Title A–Z</option>
            <option value="status">Status</option>
          </select>
        </label>

        {filter !== "all" ? (
          <StudioFilterChip
            label="Status"
            value={filter === "published" ? "Published" : filter === "scheduled" ? "Scheduled" : "Draft"}
            onClear={() => setFilter("all")}
          />
        ) : null}
        {search.trim() ? (
          <StudioFilterChip label="Search" value={search.trim()} onClear={() => setSearch("")} />
        ) : null}
        {hasFilters ? (
          <button
            type="button"
            className="inline-flex h-8 items-center rounded-full px-2.5 text-caption font-medium text-[#6d7175] hover:bg-[#f6f6f7] hover:text-[#202223]"
            onClick={() => {
              setFilter("all");
              setSearch("");
              setSort("updated");
            }}
          >
            Clear all
          </button>
        ) : null}

        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search title, slug, or category…"
          aria-label="Search posts"
          className={cn(studioSearch, "ml-auto sm:w-64")}
        />
      </div>

      <p className="text-caption text-[#6d7175]">
        {visible.length.toLocaleString("en-CA")} {visible.length === 1 ? "post" : "posts"}
      </p>

      {visible.length === 0 ? (
        <StudioEmpty title="No posts match">Try another status, or clear the search.</StudioEmpty>
      ) : (
        <div className={studioTableWrap}>
          <table className={cn(studioTable, "min-w-[44rem]")}>
            <thead>
              <tr>
                <th scope="col" className={studioTh}>
                  Post
                </th>
                <th scope="col" className={studioTh}>
                  Status
                </th>
                <th scope="col" className={studioTh}>
                  Category
                </th>
                <th scope="col" className={studioTh}>
                  Updated
                </th>
                <th scope="col" className={studioTh}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((post) => {
                const scheduled = isScheduled(post);
                const statusTone = scheduled ? "gold" : post.status === "published" ? "positive" : "muted";
                const statusLabel = scheduled ? "Scheduled" : post.status === "published" ? "Published" : "Draft";
                const actions = [
                  {
                    type: "link" as const,
                    label: "Edit",
                    href: `/studio/${encodeURIComponent(post.slug)}`,
                  },
                  {
                    type: "link" as const,
                    label: "Preview",
                    href: `/studio/${encodeURIComponent(post.slug)}/preview`,
                  },
                  ...(post.status === "published" && !scheduled
                    ? [
                        {
                          type: "link" as const,
                          label: "View live",
                          href: `/blog/${encodeURIComponent(post.slug)}`,
                        },
                      ]
                    : []),
                  {
                    type: "button" as const,
                    label: "Delete",
                    tone: "danger" as const,
                    onClick: () => setPendingDelete(post),
                  },
                ];
                return (
                  <tr key={post.id} className={studioTr}>
                    <td className={studioTd}>
                      <Link
                        href={`/studio/${encodeURIComponent(post.slug)}`}
                        className="studio-cell-title hover:text-[#008060]"
                      >
                        {post.title || "(untitled)"}
                      </Link>
                      <p className="studio-cell-meta">/{post.slug}</p>
                    </td>
                    <td className={studioTd}>
                      <StudioStatusDot label={statusLabel} tone={statusTone} />
                    </td>
                    <td className={studioTd}>
                      {post.categoryName ? (
                        <StudioMetaTag>{post.categoryName}</StudioMetaTag>
                      ) : (
                        <span className="text-[#8c9196]">—</span>
                      )}
                    </td>
                    <td className={cn(studioTd, "whitespace-nowrap text-[#6d7175]")}>
                      {formatRelativeTime(post.updatedAt)}
                    </td>
                    <td className={studioTd}>
                      <StudioRowMenu actions={actions} label={`Actions for ${post.title || "post"}`} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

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
            <strong className="text-ink">{pendingDelete.title || "(untitled)"}</strong> will be permanently deleted.
            {pendingDelete.status === "published" &&
              " It is currently live, so its page will stop working for anyone who has the link."}
          </p>
        )}
      </ConfirmDialog>
    </div>
  );
}
