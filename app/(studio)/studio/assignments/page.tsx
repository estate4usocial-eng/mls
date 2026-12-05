import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  StudioAlert,
  StudioEmpty,
  StudioPage,
  StudioSegment,
  segmentItem,
  studioBadge,
  studioClearLink,
  studioSearch,
  studioSearchButton,
  studioTable,
  studioTableWrap,
  studioTd,
  studioTh,
  studioTr,
} from "@/components/studio/chrome";
import {
  compareDate,
  compareNumber,
  compareText,
} from "@/components/studio/StudioListControls";
import { StudioLinkButton } from "@/components/studio/StudioButton";
import { SubmissionStatusPill } from "@/components/studio/StudioPills";
import { StudioMetaTag, StudioRowMenu } from "@/components/studio/StudioRowMenu";
import { StudioNavSelect } from "@/components/studio/StudioNavSelect";
import { Pagination } from "@/components/ui/Pagination";
import {
  listReviewQueue,
  REVIEW_QUEUES,
  type QueueCounts,
  type ReviewQueue,
  type ReviewSubmissionSummary,
} from "@/lib/api/studioAdmin";
import { requireStudioAccess } from "@/lib/auth/session";
import { cn } from "@/lib/utils/cn";
import { formatPrice, formatRelativeTime } from "@/lib/utils/format";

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
  const session = await requireStudioAccess();
  if (!session || !session.user.isStaff) notFound();

  const params = await searchParams;
  const queue = REVIEW_QUEUES.find((entry) => entry.key === first(params.queue))?.key ?? "open";
  const rawPurpose = first(params.purpose);
  const purpose = rawPurpose === "all" ? "" : "assignment";
  const q = first(params.q)?.trim().slice(0, 120) ?? "";
  const sort = SORT_OPTIONS.find((option) => option.value === first(params.sort))?.value ?? "-submitted";
  const page = Math.max(1, Number(first(params.page)) || 1);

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
  const hasSearchOrSort = Boolean(q || (sort && sort !== "-submitted"));
  const keep = {
    queue: queue !== "open" ? queue : undefined,
    purpose: purpose || "all",
  };

  return (
    <StudioPage
      title="Review queue"
      description="Approve, reject, or request changes. Submitters get an email."
      meta={
        !error ? (
          <span className={studioBadge}>
            {count.toLocaleString("en-CA")} {count === 1 ? "submission" : "submissions"}
          </span>
        ) : null
      }
      filters={
        <div className="flex w-full flex-wrap items-center gap-2">
          <StudioSegment label="Review queues">
            {REVIEW_QUEUES.map((entry) => (
              <Link
                key={entry.key}
                href={queueHref({ queue: entry.key, purpose, q, sort })}
                aria-current={queue === entry.key ? "page" : undefined}
                className={segmentItem(queue === entry.key)}
              >
                {entry.label}
                {counts ? (
                  <span className={cn("ml-1 tabular-nums", queue === entry.key ? "text-white/80" : "text-studio-subtle")}>
                    {counts[entry.key]}
                  </span>
                ) : null}
              </Link>
            ))}
          </StudioSegment>

          <StudioSegment label="Listing type">
            {PURPOSES.map((option) => (
              <Link
                key={option.label}
                href={queueHref({ queue, purpose: option.value, q, sort })}
                aria-current={purpose === option.value ? "page" : undefined}
                className={segmentItem(purpose === option.value)}
              >
                {option.label}
              </Link>
            ))}
          </StudioSegment>

          <StudioNavSelect
            label="Sort"
            name="sort"
            value={sort}
            pathname="/studio/assignments"
            keep={{ ...keep, q: q || undefined }}
            options={[...SORT_OPTIONS]}
            allowEmpty={false}
          />

          {hasSearchOrSort ? (
            <Link href={queueHref({ queue, purpose })} className={studioClearLink}>
              Clear
            </Link>
          ) : null}

          <form
            action="/studio/assignments"
            className="ml-auto flex min-w-[12rem] flex-1 items-center gap-2 sm:max-w-xs sm:flex-none"
          >
            {queue !== "open" ? <input type="hidden" name="queue" value={queue} /> : null}
            <input type="hidden" name="purpose" value={purpose || "all"} />
            {sort !== "-submitted" ? <input type="hidden" name="sort" value={sort} /> : null}
            <input
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Address, name, or email"
              aria-label="Search submissions"
              className={studioSearch}
            />
            <button type="submit" className={studioSearchButton}>
              Search
            </button>
          </form>
        </div>
      }
    >
      {error ? (
        <StudioAlert>{error}</StudioAlert>
      ) : items.length === 0 ? (
        <StudioEmpty title={queue === "open" && !q ? "Nothing waiting" : "No matches"}>
          {queue === "open" && !q
            ? "New listings will show up in To review."
            : "Clear filters or try another search."}
        </StudioEmpty>
      ) : (
        <>
          <div className={studioTableWrap}>
            <table className={cn(studioTable, "min-w-[44rem]")}>
              <thead>
                <tr>
                  <th scope="col" className={studioTh}>
                    Listing
                  </th>
                  <th scope="col" className={studioTh}>
                    Status
                  </th>
                  <th scope="col" className={studioTh}>
                    Price
                  </th>
                  <th scope="col" className={studioTh}>
                    Submitted
                  </th>
                  <th scope="col" className={studioTh}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const needsLink = item.purpose === "assignment" && !item.preconTitle;
                  return (
                    <tr key={item.id} className={studioTr}>
                      <td className={studioTd}>
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-14 shrink-0 overflow-hidden rounded-md bg-studio-hover">
                            {item.coverUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={item.coverUrl}
                                alt=""
                                className="h-full w-full object-cover"
                                loading="lazy"
                              />
                            ) : null}
                          </div>
                          <div className="min-w-0">
                            <Link
                              href={`/studio/assignments/${item.id}`}
                              className="studio-cell-title hover:text-navy"
                            >
                              {item.title}
                            </Link>
                            <p className="studio-cell-meta">
                              {[item.address, item.city].filter(Boolean).join(", ") || `#${item.id}`}
                              {item.purposeLabel ? ` · ${item.purposeLabel}` : ""}
                              {item.contactName ? ` · ${item.contactName}` : ""}
                            </p>
                            {needsLink ? (
                              <p className="mt-1">
                                <StudioMetaTag className="border-studio-accent bg-studio-warning-soft text-studio-warning">
                                  Needs project link
                                </StudioMetaTag>
                              </p>
                            ) : item.preconTitle ? (
                              <p className="studio-cell-meta mt-0.5">Project: {item.preconTitle}</p>
                            ) : null}
                          </div>
                        </div>
                      </td>
                      <td className={studioTd}>
                        <SubmissionStatusPill status={item.status} label={item.statusLabel} />
                      </td>
                      <td className={cn(studioTd, "whitespace-nowrap tabular-nums text-studio-ink")}>
                        {item.askingPrice ? formatPrice(item.askingPrice) : "—"}
                      </td>
                      <td className={cn(studioTd, "whitespace-nowrap text-studio-muted")}>
                        {formatRelativeTime(item.submittedAt)}
                      </td>
                      <td className={studioTd}>
                        <div className="flex items-center justify-end gap-1">
                          <StudioLinkButton href={`/studio/assignments/${item.id}`} variant="secondary">
                            Review
                          </StudioLinkButton>
                          <StudioRowMenu
                            label={`Actions for ${item.title}`}
                            actions={[
                              {
                                type: "link",
                                label: "Review",
                                href: `/studio/assignments/${item.id}`,
                              },
                            ]}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {totalPages > 1 ? (
            <Pagination
              page={page}
              totalPages={totalPages}
              buildHref={(next) => queueHref({ queue, purpose, q, sort, page: next })}
            />
          ) : null}
        </>
      )}
    </StudioPage>
  );
}
