import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  StudioAlert,
  StudioPage,
  StudioPanel,
  studioFilter,
  studioTable,
  studioTableWrap,
  studioTd,
  studioTh,
} from "@/components/studio/chrome";
import { ApiError } from "@/lib/api/client";
import {
  getStudioActivity,
  type ActivityTimelineItem,
  type StudioActivity,
} from "@/lib/api/studioActivity";
import { requireStudioAccess } from "@/lib/auth/session";
import { cn } from "@/lib/utils/cn";
import { EMPTY, formatNumber, formatPrice } from "@/lib/utils/format";

export const metadata: Metadata = { title: "Activity" };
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

export default async function StudioActivityPage({
  searchParams,
}: {
  searchParams: Promise<{ user?: string; days?: string }>;
}) {
  const session = await requireStudioAccess();
  if (!session || !session.user.isStaff) notFound();

  const params = await searchParams;
  // Keep email / username / id as typed — stripping non-digits made email
  // filters look like a no-op reload.
  const userQuery = (params.user || "").trim().slice(0, 120);
  const days = params.days === "7" || params.days === "90" ? Number(params.days) : 30;

  let report: StudioActivity | null = null;
  let error: string | null = null;
  try {
    report = await getStudioActivity(session.token, {
      days,
      user: userQuery || undefined,
    });
  } catch (err) {
    error =
      err instanceof ApiError
        ? err.message
        : "We couldn't load activity. Refresh to try again.";
  }

  const windowLabel = `${days} days`;
  const filterLabel = report?.userId
    ? `user #${report.userId}${userQuery && !/^\d+$/.test(userQuery) ? ` (${userQuery})` : ""}`
    : userQuery
      ? userQuery
      : null;

  return (
    <StudioPage
      title="Activity"
      description={
        filterLabel
          ? `Views, searches, and leads from the last ${windowLabel} for ${filterLabel}.`
          : `Views, searches, and leads from the last ${windowLabel}.`
      }
      filters={
        <form method="get" className="flex flex-wrap items-center gap-2" action="/studio/activity">
          <label className="inline-flex h-8 items-center gap-1.5 rounded-full border border-dashed border-[#c9cccf] bg-white px-2.5 text-caption font-medium text-[#202223]">
            <span className="text-[#6d7175]">Window</span>
            <select name="days" defaultValue={String(days)} aria-label="Window" className="bg-transparent focus:outline-none">
              <option value="7">7 days</option>
              <option value="30">30 days</option>
              <option value="90">90 days</option>
            </select>
          </label>
          <input
            name="user"
            defaultValue={userQuery}
            placeholder="Email, username, or id"
            aria-label="User email, username, or id"
            className={cn(studioFilter, "w-56 rounded-full")}
            autoComplete="off"
          />
          <button
            type="submit"
            className="h-8 rounded-full bg-[#008060] px-3 text-caption font-semibold text-white hover:bg-[#006e52]"
          >
            Apply
          </button>
          {userQuery ? (
            <Link
              href={`/studio/activity?days=${days}`}
              className="inline-flex h-8 items-center rounded-full px-2.5 text-caption font-medium text-[#6d7175] hover:bg-[#f6f6f7] hover:text-[#202223]"
            >
              Clear user
            </Link>
          ) : null}
        </form>
      }
    >
      {error || !report ? (
        <StudioAlert>{error || "We couldn't load activity. Refresh to try again."}</StudioAlert>
      ) : (
        <>
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Inquiries" value={report.leads.inquiries} />
            <Stat label="Assignment submissions" value={report.leads.assignmentSubmissions} />
            <Stat label="Newsletter sign-ups" value={report.leads.newsletter} />
            <Stat label="Neighbour alerts" value={report.leads.neighbourAlerts} />
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <StudioPanel title="Top listings" description="Homes people opened most.">
              {report.topListings.length === 0 ? (
                <Empty />
              ) : (
                <div className={studioTableWrap}>
                  <table className={studioTable}>
                    <thead>
                      <tr>
                        <th scope="col" className={studioTh}>
                          Listing
                        </th>
                        <th scope="col" className={cn(studioTh, "text-right")}>
                          Views
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.topListings.map((row) => (
                        <tr key={row.listingKey}>
                          <td className={studioTd}>
                            {row.listingKey ? (
                              <Link
                                href={`/property/${row.listingKey}`}
                                className="studio-cell-title text-navy underline-offset-2 hover:underline"
                              >
                                {row.address || row.listingKey}
                              </Link>
                            ) : (
                              <span className="studio-cell-title">{row.address || EMPTY}</span>
                            )}
                            <span className="studio-cell-meta">
                              {[row.city, row.listingKey].filter(Boolean).join(" · ")}
                            </span>
                          </td>
                          <td className={cn(studioTd, "text-right tabular-nums text-ink-muted")}>{row.views}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </StudioPanel>
            <StudioPanel title="Top projects" description="Pre-construction pages and clicks.">
              {report.topProjects.length === 0 ? (
                <Empty />
              ) : (
                <div className={studioTableWrap}>
                  <table className={studioTable}>
                    <thead>
                      <tr>
                        <th scope="col" className={studioTh}>
                          Project
                        </th>
                        <th scope="col" className={cn(studioTh, "text-right")}>
                          Views
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.topProjects.map((row) => (
                        <tr key={row.id}>
                          <td className={studioTd}>
                            {row.id ? (
                              <Link
                                href={`/preconstruction/${row.id}`}
                                className="studio-cell-title text-navy underline-offset-2 hover:underline"
                              >
                                {row.title}
                              </Link>
                            ) : (
                              <span className="studio-cell-title">{row.title}</span>
                            )}
                            <span className="studio-cell-meta">
                              Floor plans {row.floorPlans} · Pricing {row.pricing} · Contact {row.contact}
                            </span>
                          </td>
                          <td className={cn(studioTd, "text-right tabular-nums text-ink-muted")}>{row.views}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </StudioPanel>
          </section>

          <StudioPanel
            title="Searches"
            description={`${report.searches.count.toLocaleString("en-CA")} searches, including ${report.searches.aiCount.toLocaleString("en-CA")} through the assistant.`}
          >
            {report.searches.topQueries.length === 0 ? (
              <Empty />
            ) : (
              <div className={studioTableWrap}>
                <table className={studioTable}>
                  <thead>
                    <tr>
                      <th scope="col" className={studioTh}>
                        Query
                      </th>
                      <th scope="col" className={cn(studioTh, "text-right")}>
                        Count
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.searches.topQueries.map((row) => (
                      <tr key={row.query}>
                        <td className={cn(studioTd, "text-ink")}>{row.query}</td>
                        <td className={cn(studioTd, "text-right tabular-nums text-ink-muted")}>{row.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </StudioPanel>

          <StudioPanel
            title={
              report.userId
                ? `Detailed timeline for user #${report.userId}`
                : "Detailed recent timeline"
            }
            description="Property address, MLS®, price and other context for each event — not just ids."
          >
            {report.timeline.length === 0 ? (
              <Empty />
            ) : (
              <div className={studioTableWrap}>
                <table className={cn(studioTable, "min-w-[52rem]")}>
                  <thead>
                    <tr>
                      <th scope="col" className={studioTh}>
                        Event
                      </th>
                      <th scope="col" className={studioTh}>
                        Property / detail
                      </th>
                      <th scope="col" className={studioTh}>
                        Who
                      </th>
                      <th scope="col" className={studioTh}>
                        When
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.timeline.map((row, index) => (
                      <tr key={`${row.at}-${row.kind}-${index}`}>
                        <td className={studioTd}>
                          <span className="studio-cell-title">{KIND_LABELS[row.kind] ?? row.kind}</span>
                          {row.intent ? (
                            <span className="studio-cell-meta capitalize">{row.intent.replace(/_/g, " ")}</span>
                          ) : null}
                        </td>
                        <td className={studioTd}>
                          <TimelineSubject row={row} />
                        </td>
                        <td className={cn(studioTd, "text-ink-muted")}>
                          {row.userEmail ? (
                            <Link
                              href={`/studio/activity?days=${days}&user=${encodeURIComponent(row.userEmail)}`}
                              className="text-navy underline-offset-2 hover:underline"
                            >
                              {row.userEmail}
                            </Link>
                          ) : (
                            "Guest"
                          )}
                        </td>
                        <td className={cn(studioTd, "whitespace-nowrap text-ink-muted")}>
                          {row.at.slice(0, 16).replace("T", " ")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </StudioPanel>
        </>
      )}
    </StudioPage>
  );
}

function TimelineSubject({ row }: { row: ActivityTimelineItem }) {
  const title = row.address || row.label || EMPTY;
  const meta: string[] = [];
  if (row.detail) meta.push(row.detail);
  if (row.mls && !row.detail?.includes(row.mls)) meta.push(`MLS® ${row.mls}`);
  if (row.price != null && !row.detail?.includes("$")) meta.push(formatPrice(row.price));
  if (row.beds != null && !row.detail?.includes("bed")) meta.push(`${formatNumber(row.beds)} bed`);
  if (row.baths != null && !row.detail?.includes("bath")) meta.push(`${formatNumber(row.baths)} bath`);
  if (row.message) meta.push(row.message);

  return (
    <div className="min-w-0 space-y-0.5">
      {row.href ? (
        <Link
          href={row.href}
          className="studio-cell-title block text-navy underline-offset-2 hover:underline"
        >
          {title}
        </Link>
      ) : (
        <span className="studio-cell-title block">{title}</span>
      )}
      {meta.length > 0 ? (
        <span className="studio-cell-meta block whitespace-normal break-words">{meta.join(" · ")}</span>
      ) : null}
      {row.listingKey && row.listingKey !== title ? (
        <span className="studio-cell-meta block text-[11px] text-ink-subtle">Key {row.listingKey}</span>
      ) : null}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-[#e3e3e3] bg-white px-4 py-3.5 shadow-sm">
      <p className="text-caption text-[#6d7175]">{label}</p>
      <p className="mt-1 text-h2 tabular-nums text-[#202223]">{value.toLocaleString("en-CA")}</p>
    </div>
  );
}

function Empty() {
  return <p className="py-3 text-small text-ink-muted">Nothing recorded in this window yet.</p>;
}
