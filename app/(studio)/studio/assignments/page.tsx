import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, ClipboardCheck, ImageOff, Inbox, Link2Off, LogOut, MessageSquareWarning, Search, Star, XCircle } from "lucide-react";
import {
  compareDate,
  compareNumber,
  compareText,
} from "@/components/studio/StudioListControls";
import { StudioLinkButton } from "@/components/studio/StudioButton";
import { StudioNavSelect } from "@/components/studio/StudioNavSelect";
import { AssignmentRowActions } from "@/components/studio/assignments/AssignmentRowActions";
import { SubmissionStatusBadge } from "@/components/studio/assignments/SubmissionStatusBadge";
import { Banner } from "@/components/studio/ui/Banner";
import { PageHeader } from "@/components/studio/ui/PageHeader";
import { StatCard, StatGrid } from "@/components/studio/ui/StatCard";
import { SearchForm, SegmentedLinks, StatusTabs } from "@/components/studio/ui/ListToolbar";
import { Pagination } from "@/components/ui/Pagination";
import {
  hasPendingWithdrawal,
  listReviewQueue,
  REVIEW_QUEUES,
  type QueueCounts,
  type ReviewQueue,
  type ReviewSubmissionSummary,
} from "@/lib/api/studioAdmin";
import { requireStudioPermission } from "@/lib/auth/session";
import { cn } from "@/lib/utils/cn";
import { formatDate, formatPrice, formatRelativeTime } from "@/lib/utils/format";

export const metadata: Metadata = { title: "Assignment review" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 25;
const PURPOSES = [
  { value: "assignment", label: "Assignments" },
  { value: "", label: "All listings" },
] as const;
const SORT_OPTIONS = [
  { value: "-submitted", label: "Newest submitted" },
  { value: "submitted", label: "Oldest submitted" },
  { value: "title", label: "Title A–Z" },
  { value: "-price", label: "Price: high to low" },
  { value: "price", label: "Price: low to high" },
] as const;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const queueLabelOf = (queue: ReviewQueue) => REVIEW_QUEUES.find((entry) => entry.key === queue)?.label ?? queue;

function queueHref(next: {
  queue: ReviewQueue;
  purpose: string;
  q?: string;
  sort?: string;
  page?: number;
}) {
  const query = new URLSearchParams();
  if (next.queue !== "open") query.set("queue", next.queue);
  query.set("purpose", next.purpose || "all");
  if (next.q) query.set("q", next.q);
  if (next.sort && next.sort !== "-submitted") query.set("sort", next.sort);
  if (next.page && next.page > 1) query.set("page", String(next.page));
  return `/studio/assignments?${query}`;
}

function sortItems(items: ReviewSubmissionSummary[], sort: string) {
  const next = [...items];
  next.sort((a, b) => {
    switch (sort) {
      case "submitted":
        return compareDate(a.submittedAt, b.submittedAt);
      case "title":
        return compareText(a.title, b.title);
      case "price":
        return compareNumber(a.askingPrice, b.askingPrice);
      case "-price":
        return compareNumber(b.askingPrice, a.askingPrice);
      case "-submitted":
      default:
        return compareDate(b.submittedAt, a.submittedAt);
    }
  });
  return next;
}

export default async function StudioAssignmentsPage({ searchParams }: PageProps<"/studio/assignments">) {
  const session = await requireStudioPermission("submissions.view");
  if (!session) notFound();

  const params = await searchParams;
  const queue = REVIEW_QUEUES.find((entry) => entry.key === first(params.queue))?.key ?? "open";
  const rawPurpose = first(params.purpose);
  const purpose = rawPurpose === "all" ? "" : "assignment";
  const q = first(params.q)?.trim().slice(0, 120) ?? "";
  const sort = SORT_OPTIONS.find((option) => option.value === first(params.sort))?.value ?? "-submitted";
  const page = Math.max(1, Number(first(params.page)) || 1);

  // One request: the backend returns the page plus a count for every queue.
  let items: ReviewSubmissionSummary[] = [];
  let counts: QueueCounts | null = null;
  let count = 0;
  let error: string | null = null;
  try {
    const result = await listReviewQueue(session.token, { queue, purpose, q, page });
    items = sortItems(result.items, sort);
    counts = result.counts;
    count = result.count;
  } catch {
    error = "We couldn't load the review queue. Refresh to try again.";
  }
  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const from = count ? (page - 1) * PAGE_SIZE + 1 : 0;
  const to = Math.min(count, page * PAGE_SIZE);
  const keep = {
    queue: queue !== "open" ? queue : undefined,
    purpose: purpose || "all",
  };
  const kind = purpose === "assignment" ? "assignment" : "listing";
  const goTo = (next: ReviewQueue) => queueHref({ queue: next, purpose, q, sort });

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Listings"
        title="Review queue"
        description="Approve, reject, or request changes on submitted listings. Submitters get an email with your note."
        actions={
          counts && counts.open > 0 && queue !== "open" ? (
            <StudioLinkButton href={goTo("open")} size="md">
              <ClipboardCheck className="h-4 w-4" aria-hidden />
              Review {counts.open.toLocaleString("en-CA")} waiting
            </StudioLinkButton>
          ) : null
        }
      />

      <StatGrid>
        <StatCard
          label="To review"
          value={fmt(counts?.open)}
          icon={Inbox}
          tone="accent"
          href={goTo("open")}
          hint={counts?.open ? "Waiting for a decision" : "Nothing waiting"}
        />
        <StatCard
          label="Needs changes"
          value={fmt(counts?.needs_changes)}
          icon={MessageSquareWarning}
          tone="warning"
          href={goTo("needs_changes")}
          hint="Sent back to the submitter"
        />
        <StatCard
          label="Approved"
          value={fmt(counts?.approved)}
          icon={CheckCircle2}
          href={goTo("approved")}
          hint={
            counts?.all
              ? `${Math.round(((counts.approved ?? 0) / counts.all) * 100)}% of all submissions`
              : "Live on the site"
          }
        />
        <StatCard
          label="Rejected"
          value={fmt(counts?.rejected)}
          icon={XCircle}
          href={goTo("rejected")}
          hint={counts ? `${fmt(counts.all)} submissions in total` : "Declined or unpublished"}
        />
      </StatGrid>

      {counts && counts.withdrawals > 0 && queue !== "withdrawals" ? (
        <Banner tone="warning">
          <span className="font-semibold">
            {counts.withdrawals.toLocaleString("en-CA")} withdrawal{" "}
            {counts.withdrawals === 1 ? "request" : "requests"} to review.
          </span>{" "}
          These listings were archived (taken off the site) when the owner asked. Confirm each withdrawal or
          restore the listing.{" "}
          <Link href={goTo("withdrawals")} className="font-semibold underline">
            Review requests
          </Link>
        </Banner>
      ) : null}

      <section className="rounded-studio-card border border-studio-line bg-white shadow-studio">
        <div className="border-b border-studio-line px-2 sm:px-3">
          <StatusTabs
            label="Review queues"
            value={queue}
            hrefFor={(value) => goTo(value as ReviewQueue)}
            items={REVIEW_QUEUES.map((entry) => ({
              value: entry.key,
              label: entry.label,
              count: counts ? counts[entry.key] : null,
            }))}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 p-3 sm:px-4">
          <SearchForm
            action="/studio/assignments"
            value={q}
            placeholder="Address, name, or email"
            label="Search submissions"
            keep={{ ...keep, sort: sort !== "-submitted" ? sort : undefined }}
            clearHref={queueHref({ queue, purpose, sort })}
            className="min-w-[14rem] flex-1 sm:max-w-md"
          />
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <SegmentedLinks
              label="Listing type"
              value={purpose}
              items={PURPOSES.map((option) => ({
                value: option.value,
                label: option.label,
                href: queueHref({ queue, purpose: option.value, q, sort }),
              }))}
            />
            <StudioNavSelect
              label="Sort"
              name="sort"
              value={sort}
              pathname="/studio/assignments"
              keep={{ ...keep, q: q || undefined }}
              options={[...SORT_OPTIONS]}
              allowEmpty={false}
            />
          </div>
        </div>

        {error ? (
          <div className="p-4 pt-0">
            <Banner tone="critical">{error}</Banner>
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            queue={queue}
            q={q}
            kind={kind}
            clearHref={queueHref({ queue, purpose })}
            allHref={queueHref({ queue: "all", purpose })}
          />
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto border-t border-studio-line-soft md:block">
              <table className="w-full min-w-[52rem] border-collapse text-left text-small">
                <thead>
                  <tr className="bg-studio-soft text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-studio-muted">
                    <th scope="col" className="px-4 py-2.5 font-semibold">Listing</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Status</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Submitter</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-semibold">Price</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Submitted</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-semibold">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-studio-line-soft">
                  {items.map((item) => (
                    <tr key={item.id} className="group relative transition-colors hover:bg-studio-hover/60">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Thumb src={item.coverUrl} className="h-11 w-16" />
                          <div className="min-w-0">
                            <Link
                              href={`/studio/assignments/${item.id}`}
                              className="block truncate font-semibold text-studio-ink after:absolute after:inset-0 hover:underline"
                            >
                              {item.title || `Submission #${item.id}`}
                            </Link>
                            <p className="truncate text-caption text-studio-muted">
                              {[item.address, item.city].filter(Boolean).join(", ") || `#${item.id}`}
                              {item.purposeLabel ? ` · ${item.purposeLabel}` : ""}
                            </p>
                            <ProjectLine item={item} className="mt-1" />
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <SubmissionStatusBadge status={item.status} label={item.statusLabel} />
                          <WithdrawalChip item={item} />
                          {item.isFeatured ? (
                            <span title="Pinned to the homepage" className="inline-flex items-center gap-1 text-[0.6875rem] font-semibold text-studio-accent-dark">
                              <Star className="h-3 w-3 fill-current" aria-hidden />
                              Pinned
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="max-w-[14rem] px-3 py-3">
                        <p className="truncate text-studio-ink">{item.contactName || "—"}</p>
                        <p className="truncate text-caption text-studio-muted">
                          {[item.submitterTypeLabel, item.contactEmail].filter(Boolean).join(" · ")}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right font-medium tabular-nums text-studio-ink">
                        {item.askingPrice ? formatPrice(item.askingPrice) : <span className="font-normal text-studio-subtle">—</span>}
                        {item.assignmentFee ? (
                          <span className="block text-caption font-normal text-studio-muted">Fee {formatPrice(item.assignmentFee)}</span>
                        ) : null}
                      </td>
                      <td
                        className="whitespace-nowrap px-3 py-3 text-studio-muted"
                        title={item.submittedAt ? formatDate(item.submittedAt) : undefined}
                      >
                        {item.submittedAt ? formatRelativeTime(item.submittedAt) : <span className="text-studio-subtle">—</span>}
                        {item.photoCount ? (
                          <span className="block text-caption">
                            {item.photoCount} photo{item.photoCount === 1 ? "" : "s"}
                          </span>
                        ) : null}
                      </td>
                      <td className="relative z-[1] px-4 py-3">
                        <AssignmentRowActions item={item} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Phone / small tablet: stacked cards */}
            <ul className="divide-y divide-studio-line-soft border-t border-studio-line-soft md:hidden">
              {items.map((item) => (
                <li key={item.id} className="relative flex gap-3 p-3">
                  <Thumb src={item.coverUrl} className="h-16 w-20" />
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/studio/assignments/${item.id}`}
                      className="block truncate font-semibold text-studio-ink after:absolute after:inset-0"
                    >
                      {item.title || `Submission #${item.id}`}
                    </Link>
                    <p className="truncate text-caption text-studio-muted">
                      {[item.contactName, item.city].filter(Boolean).join(" · ") || `#${item.id}`}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <SubmissionStatusBadge status={item.status} label={item.statusLabel} />
                      <WithdrawalChip item={item} />
                      {item.askingPrice ? (
                        <span className="text-caption font-semibold tabular-nums text-studio-ink">{formatPrice(item.askingPrice)}</span>
                      ) : null}
                      {item.submittedAt ? (
                        <span className="text-caption text-studio-muted">{formatRelativeTime(item.submittedAt)}</span>
                      ) : null}
                      {item.isFeatured ? <Star className="h-3.5 w-3.5 fill-studio-accent text-studio-accent" aria-label="Pinned" /> : null}
                    </div>
                    <ProjectLine item={item} className="mt-1.5" />
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}

        {!error && count > 0 ? (
          <div className="flex flex-wrap items-center gap-3 border-t border-studio-line-soft px-4 py-3">
            <p className="text-caption text-studio-muted">
              Showing <span className="font-semibold tabular-nums text-studio-ink">{from}–{to}</span> of{" "}
              <span className="font-semibold tabular-nums text-studio-ink">{count.toLocaleString("en-CA")}</span>{" "}
              {count === 1 ? "submission" : "submissions"}
              {queue !== "all" ? ` in ${queueLabelOf(queue)}` : ""}
            </p>
            {totalPages > 1 ? (
              <div className="ml-auto">
                <Pagination
                  page={page}
                  totalPages={totalPages}
                  buildHref={(next) => queueHref({ queue, purpose, q, sort, page: next })}
                />
              </div>
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}

function fmt(value: number | null | undefined) {
  return typeof value === "number" ? value.toLocaleString("en-CA") : "—";
}

function Thumb({ src, className }: { src: string | null; className?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" loading="lazy" className={cn("shrink-0 rounded-lg bg-studio-soft object-cover", className)} />
  ) : (
    <span className={cn("grid shrink-0 place-items-center rounded-lg bg-studio-soft text-studio-subtle", className)} aria-hidden>
      <ImageOff className="h-4 w-4" />
    </span>
  );
}

/** The owner asked to take this listing down (archived at once) and no one has settled it yet. */
function WithdrawalChip({ item }: { item: ReviewSubmissionSummary }) {
  if (!hasPendingWithdrawal(item) || !item.withdrawalRequestedAt) return null;
  return (
    <span
      title={`Withdrawal requested ${formatDate(item.withdrawalRequestedAt)}`}
      className="inline-flex items-center gap-1 rounded-md bg-studio-warning-soft px-1.5 py-0.5 text-[0.6875rem] font-semibold text-studio-warning"
    >
      <LogOut className="h-3 w-3" aria-hidden />
      {item.archivedForWithdrawal ? "Archived on withdrawal request" : "Withdrawal requested"}{" "}
      {formatRelativeTime(item.withdrawalRequestedAt)}
    </span>
  );
}

/** Pre-con link status: assignments need one before they show on a project page. */
function ProjectLine({ item, className }: { item: ReviewSubmissionSummary; className?: string }) {
  if (item.purpose === "assignment" && !item.preconTitle) {
    return (
      <p className={className}>
        <span className="inline-flex items-center gap-1 rounded-md bg-studio-warning-soft px-1.5 py-0.5 text-[0.6875rem] font-semibold text-studio-warning">
          <Link2Off className="h-3 w-3" aria-hidden />
          Needs project link
        </span>
      </p>
    );
  }
  if (item.preconTitle) {
    return <p className={cn("truncate text-caption text-studio-muted", className)}>Project: {item.preconTitle}</p>;
  }
  return null;
}

function EmptyState({
  queue,
  q,
  kind,
  clearHref,
  allHref,
}: {
  queue: ReviewQueue;
  q: string;
  kind: string;
  clearHref: string;
  allHref: string;
}) {
  const clear = queue === "open" && !q;
  const Icon = clear ? CheckCircle2 : Search;
  return (
    <div className="border-t border-studio-line-soft px-6 py-14 text-center">
      <span
        className={cn(
          "mx-auto grid h-12 w-12 place-items-center rounded-full",
          clear ? "bg-studio-success-soft text-studio-success" : "bg-studio-soft text-studio-subtle",
        )}
        aria-hidden
      >
        <Icon className="h-5 w-5" />
      </span>
      <p className="mt-3 text-[1rem] font-semibold text-studio-ink">{clear ? "Queue is clear" : "No matching submissions"}</p>
      <p className="mx-auto mt-1 max-w-sm text-small text-studio-muted">
        {clear
          ? `Every ${kind} has a decision. New submissions will show up here in To review.`
          : q
            ? `Nothing in ${queueLabelOf(queue)} matches “${q}”. Try another search or clear it.`
            : `There are no ${kind}s in ${queueLabelOf(queue)} right now.`}
      </p>
      <div className="mt-4 flex justify-center gap-2">
        {q ? (
          <StudioLinkButton href={clearHref} variant="secondary">
            Clear search
          </StudioLinkButton>
        ) : null}
        {queue !== "all" ? (
          <StudioLinkButton href={allHref} variant={q ? "ghost" : "secondary"}>
            View all submissions
          </StudioLinkButton>
        ) : null}
      </div>
    </div>
  );
}
