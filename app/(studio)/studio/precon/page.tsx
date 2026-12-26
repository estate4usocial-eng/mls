import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Archive, Building2, CheckCircle2, ExternalLink, FilePen, ImageOff, Pencil, Plus, Star } from "lucide-react";
import { compareDate, compareNumber, compareText } from "@/components/studio/StudioListControls";
import { PreconBulkUpload } from "@/components/studio/PreconBulkUpload";
import { StudioRowMenu } from "@/components/studio/StudioRowMenu";
import { StudioLinkButton } from "@/components/studio/StudioButton";
import { StudioNavSelect } from "@/components/studio/StudioNavSelect";
import { Banner } from "@/components/studio/ui/Banner";
import { StatusBadge, type StudioTone } from "@/components/studio/ui/Badge";
import { PageHeader } from "@/components/studio/ui/PageHeader";
import { StatCard, StatGrid } from "@/components/studio/ui/StatCard";
import { SearchForm, StatusTabs, ViewToggle, hrefWith } from "@/components/studio/ui/ListToolbar";
import { Pagination } from "@/components/ui/Pagination";
import { salesStageLabel } from "@/lib/api/preconstruction";
import { listStudioPrecon, PRECON_STATUSES, type StudioPreconSummary } from "@/lib/api/studioAdmin";
import { can, canAll } from "@/lib/auth/permissions";
import { requireStudioPermission } from "@/lib/auth/session";
import { preconPath } from "@/lib/seo/urls";
import { cn } from "@/lib/utils/cn";
import { formatDate, formatPrice, formatRelativeTime } from "@/lib/utils/format";

export const metadata: Metadata = { title: "Pre-con projects" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 25;
const SORT_OPTIONS = [
  { value: "title", label: "Title A–Z" },
  { value: "-title", label: "Title Z–A" },
  { value: "price", label: "Price: low to high" },
  { value: "-price", label: "Price: high to low" },
  { value: "-published", label: "Recently published" },
  { value: "status", label: "Status" },
] as const;

const STATUS_TONE: Record<string, StudioTone> = {
  publish: "success",
  draft: "neutral",
  private: "info",
  archived: "warning",
};

const STAGE_TONE: Record<string, StudioTone> = {
  coming_soon: "info",
  registering_now: "info",
  vip_release: "accent",
  now_selling: "success",
  under_construction: "warning",
  move_in_ready: "success",
  sold_out: "neutral",
};

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const statusLabelOf = (status: string) => PRECON_STATUSES.find((s) => s.value === status)?.label ?? status;

function sortProjects(items: StudioPreconSummary[], sort: string) {
  const next = [...items];
  next.sort((a, b) => {
    switch (sort) {
      case "-title":
        return compareText(b.title, a.title);
      case "price":
        return compareNumber(a.price, b.price);
      case "-price":
        return compareNumber(b.price, a.price);
      case "-published":
        return compareDate(b.publishedAt, a.publishedAt);
      case "status":
        return compareText(a.status, b.status) || compareText(a.title, b.title);
      case "title":
      default:
        return compareText(a.title, b.title);
    }
  });
  return next;
}

/** Staff list of every pre-con project, any status. */
export default async function StudioPreconPage({ searchParams }: PageProps<"/studio/precon">) {
  const session = await requireStudioPermission("precon.view");
  if (!session) notFound();

  const params = await searchParams;
  const q = first(params.q)?.trim().slice(0, 120) ?? "";
  const status = PRECON_STATUSES.find((s) => s.value === first(params.status))?.value ?? "";
  const sort = SORT_OPTIONS.find((option) => option.value === first(params.sort))?.value ?? "title";
  const view = first(params.view) === "grid" ? "grid" : "table";
  const page = Math.max(1, Number(first(params.page)) || 1);

  const state = {
    q: q || undefined,
    status: status || undefined,
    sort: sort !== "title" ? sort : undefined,
    view: view !== "table" ? view : undefined,
  };
  const href = (next: Partial<Record<keyof typeof state | "page", string | number | undefined>>) =>
    hrefWith("/studio/precon", { ...state, ...next });

  // The list, plus one tiny request per status for the tab counts (they
  // respect the search so the numbers match what a click would show).
  const [listResult, ...countResults] = await Promise.allSettled([
    listStudioPrecon(session.token, { q, status, page, pageSize: PAGE_SIZE }),
    listStudioPrecon(session.token, { q, pageSize: 1 }),
    ...PRECON_STATUSES.map((s) => listStudioPrecon(session.token, { q, status: s.value, pageSize: 1 })),
  ]);

  const error = listResult.status === "rejected" ? "We couldn't load the projects. Refresh to try again." : null;
  const projects = listResult.status === "fulfilled" ? sortProjects(listResult.value.items, sort) : [];
  const count = listResult.status === "fulfilled" ? listResult.value.count : 0;
  const countOf = (i: number) => (countResults[i]?.status === "fulfilled" ? countResults[i].value.count : null);
  const total = countOf(0);
  const statusCounts = Object.fromEntries(PRECON_STATUSES.map((s, i) => [s.value, countOf(i + 1)]));
  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const from = count ? (page - 1) * PAGE_SIZE + 1 : 0;
  const to = Math.min(count, page * PAGE_SIZE);
  const filtered = Boolean(q || status);
  // Readers get "Open" rows and no create or import controls.
  const canAdd = can(session.user, "precon.add");
  const canEdit = can(session.user, "precon.edit");
  // The spreadsheet import adds, edits and sets any status, so it needs all of these.
  const canBulk = canAll(session.user, ["precon.add", "precon.edit", "precon.publish", "precon.unpublish", "precon.archive"]);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Listings"
        title="Pre-construction"
        description={
          canEdit
            ? "Projects, photos, documents and sales stage. Click a project to edit it."
            : "Projects, photos, documents and sales stage. Click a project to open it."
        }
        actions={
          canAdd ? (
            <StudioLinkButton href="/studio/precon/new" size="md">
              <Plus className="h-4 w-4" aria-hidden />
              New project
            </StudioLinkButton>
          ) : undefined
        }
      />

      <StatGrid>
        <StatCard label="All projects" value={fmt(total)} icon={Building2} href={href({ status: undefined, page: undefined })} hint={q ? `Matching “${q}”` : "Every status"} />
        <StatCard
          label="Published"
          value={fmt(statusCounts.publish)}
          icon={CheckCircle2}
          tone="accent"
          href={href({ status: "publish", page: undefined })}
          hint={total ? `${Math.round(((statusCounts.publish ?? 0) / total) * 100)}% of projects live` : "Live on the site"}
        />
        <StatCard label="Drafts" value={fmt(statusCounts.draft)} icon={FilePen} href={href({ status: "draft", page: undefined })} hint="Not visible to visitors" />
        <StatCard
          label="Private & archived"
          value={fmt((statusCounts.private ?? 0) + (statusCounts.archived ?? 0))}
          icon={Archive}
          tone="warning"
          href={href({ status: "archived", page: undefined })}
          hint="Hidden from the public site"
        />
      </StatGrid>

      <section className="rounded-studio-card border border-studio-line bg-white shadow-studio">
        <div className="border-b border-studio-line px-2 sm:px-3">
          <StatusTabs
            label="Filter by status"
            value={status}
            hrefFor={(value) => href({ status: value || undefined, page: undefined })}
            items={[
              { value: "", label: "All", count: total },
              ...PRECON_STATUSES.map((s) => ({ value: s.value, label: s.label, count: statusCounts[s.value] })),
            ]}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 p-3 sm:px-4">
          <SearchForm
            action="/studio/precon"
            value={q}
            placeholder="Search name, address, developer or ID"
            label="Search projects"
            keep={{ status: state.status, sort: state.sort, view: state.view }}
            clearHref={href({ q: undefined, page: undefined })}
            className="min-w-[14rem] flex-1 sm:max-w-md"
          />
          <div className="ml-auto flex items-center gap-2">
            <StudioNavSelect
              label="Sort"
              name="sort"
              value={sort}
              pathname="/studio/precon"
              keep={{ q: state.q, status: state.status, view: state.view }}
              options={[...SORT_OPTIONS]}
              allowEmpty={false}
            />
            <ViewToggle value={view} hrefFor={(next) => href({ view: next === "table" ? undefined : next })} />
          </div>
        </div>

        {error ? (
          <div className="p-4 pt-0">
            <Banner tone="critical">{error}</Banner>
          </div>
        ) : projects.length === 0 ? (
          <EmptyState filtered={filtered} q={q} status={status} clearHref="/studio/precon" canAdd={canAdd} canBulk={canBulk} />
        ) : view === "grid" ? (
          <ul className="grid grid-cols-1 gap-4 border-t border-studio-line-soft p-4 min-[560px]:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {projects.map((project) => (
              <ProjectCard key={project.id} project={project} />
            ))}
          </ul>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto border-t border-studio-line-soft md:block">
              <table className="w-full min-w-[56rem] border-collapse text-left text-small">
                <thead>
                  <tr className="bg-studio-soft text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-studio-muted">
                    <th scope="col" className="px-4 py-2.5 font-semibold">Project</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Status</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Sales stage</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-semibold">From</th>
                    <th scope="col" className="px-3 py-2.5 font-semibold">Published</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-semibold">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-studio-line-soft">
                  {projects.map((project) => (
                    <tr key={project.id} className="group relative transition-colors hover:bg-studio-hover/60">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Thumb src={project.image} className="h-11 w-16" />
                          <div className="min-w-0">
                            <Link
                              href={`/studio/precon/${project.id}`}
                              className="block truncate font-semibold text-studio-ink after:absolute after:inset-0 hover:underline"
                            >
                              {project.title}
                            </Link>
                            <p className="truncate text-caption text-studio-muted">
                              {[project.developer, project.address].filter(Boolean).join(" · ") || `#${project.id}`}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge tone={STATUS_TONE[project.status] ?? "neutral"}>{statusLabelOf(project.status)}</StatusBadge>
                          {project.isFeatured ? (
                            <span title="Featured on the homepage" className="inline-flex items-center gap-1 text-[0.6875rem] font-semibold text-studio-accent-dark">
                              <Star className="h-3 w-3 fill-current" aria-hidden />
                              Featured
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        {project.salesStage ? (
                          <StatusBadge tone={STAGE_TONE[project.salesStage] ?? "neutral"} dot={false}>
                            {salesStageLabel(project.salesStage)}
                          </StatusBadge>
                        ) : (
                          <span className="text-studio-subtle">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-medium tabular-nums text-studio-ink">
                        {project.price ? formatPrice(project.price) : <span className="font-normal text-studio-subtle">—</span>}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-studio-muted" title={project.publishedAt ? formatDate(project.publishedAt) : undefined}>
                        {project.publishedAt ? formatRelativeTime(project.publishedAt) : <span className="text-studio-subtle">Never</span>}
                        {project.assignmentCount ? (
                          <span className="block text-caption">
                            {project.assignmentCount} assignment{project.assignmentCount === 1 ? "" : "s"}
                          </span>
                        ) : null}
                      </td>
                      <td className="relative z-[1] px-4 py-3">
                        <RowActions project={project} canEdit={canEdit} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Phone / small tablet: stacked cards */}
            <ul className="divide-y divide-studio-line-soft border-t border-studio-line-soft md:hidden">
              {projects.map((project) => (
                <li key={project.id} className="relative flex gap-3 p-3">
                  <Thumb src={project.image} className="h-16 w-20" />
                  <div className="min-w-0 flex-1">
                    <Link href={`/studio/precon/${project.id}`} className="block truncate font-semibold text-studio-ink after:absolute after:inset-0">
                      {project.title}
                    </Link>
                    <p className="truncate text-caption text-studio-muted">{project.developer || project.address || `#${project.id}`}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <StatusBadge tone={STATUS_TONE[project.status] ?? "neutral"}>{statusLabelOf(project.status)}</StatusBadge>
                      {project.price ? <span className="text-caption font-semibold tabular-nums text-studio-ink">{formatPrice(project.price)}</span> : null}
                      {project.isFeatured ? <Star className="h-3.5 w-3.5 fill-studio-accent text-studio-accent" aria-label="Featured" /> : null}
                    </div>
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
              <span className="font-semibold tabular-nums text-studio-ink">{count.toLocaleString("en-CA")}</span>
              {status ? ` ${statusLabelOf(status).toLowerCase()}` : ""} project{count === 1 ? "" : "s"}
            </p>
            {totalPages > 1 ? (
              <div className="ml-auto">
                <Pagination page={page} totalPages={totalPages} buildHref={(next) => href({ page: next > 1 ? next : undefined })} />
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      {canBulk ? <PreconBulkUpload /> : null}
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

function RowActions({ project, canEdit }: { project: StudioPreconSummary; canEdit: boolean }) {
  const live = project.status === "publish";
  const openLabel = canEdit ? "Edit" : "Open";
  return (
    <div className="flex items-center justify-end gap-1">
      <Link
        href={`/studio/precon/${project.id}`}
        className="hidden h-8 items-center gap-1.5 rounded-lg border border-studio-line bg-white px-2.5 text-caption font-semibold text-studio-ink opacity-0 transition-opacity hover:bg-studio-hover focus-visible:opacity-100 group-hover:opacity-100 lg:inline-flex"
      >
        <Pencil className="h-3 w-3" aria-hidden />
        {openLabel}
      </Link>
      {live ? (
        <Link
          href={preconPath(project.id, project.slug || project.title)}
          target="_blank"
          aria-label={`View ${project.title} on the site`}
          title="View on site"
          className="grid h-8 w-8 place-items-center rounded-lg text-studio-muted hover:bg-studio-hover hover:text-studio-ink"
        >
          <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </Link>
      ) : null}
      <StudioRowMenu
        label={`Actions for ${project.title}`}
        actions={[
          { type: "link", label: openLabel, href: `/studio/precon/${project.id}` },
          ...(live ? [{ type: "link" as const, label: "View on site", href: preconPath(project.id, project.slug || project.title), external: true }] : []),
        ]}
      />
    </div>
  );
}

function ProjectCard({ project }: { project: StudioPreconSummary }) {
  return (
    <li className="group relative overflow-hidden rounded-[12px] border border-studio-line bg-white transition-[border-color,box-shadow,transform] duration-150 hover:-translate-y-px hover:border-studio-input hover:shadow-studio">
      <div className="relative aspect-[16/10] bg-studio-soft">
        {project.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={project.image} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <span className="grid h-full w-full place-items-center text-studio-subtle" aria-hidden>
            <ImageOff className="h-6 w-6" />
          </span>
        )}
        <span className="absolute left-2.5 top-2.5 flex gap-1.5">
          <StatusBadge tone={STATUS_TONE[project.status] ?? "neutral"} className="shadow-sm">
            {statusLabelOf(project.status)}
          </StatusBadge>
          {project.isFeatured ? (
            <span className="inline-flex h-6 items-center gap-1 rounded-full bg-studio-accent px-2 text-[0.6875rem] font-semibold text-[#1b1b1b] shadow-sm">
              <Star className="h-3 w-3 fill-current" aria-hidden />
              Featured
            </span>
          ) : null}
        </span>
      </div>
      <div className="p-3.5">
        <Link href={`/studio/precon/${project.id}`} className="block truncate font-semibold text-studio-ink after:absolute after:inset-0">
          {project.title}
        </Link>
        <p className="truncate text-caption text-studio-muted">{project.address || project.developer || `#${project.id}`}</p>
        <div className="mt-2.5 flex items-center gap-2">
          <span className="text-small font-semibold tabular-nums text-studio-ink">{project.price ? `From ${formatPrice(project.price)}` : "Price TBA"}</span>
          {project.salesStage ? (
            <StatusBadge tone={STAGE_TONE[project.salesStage] ?? "neutral"} dot={false} className="ml-auto">
              {salesStageLabel(project.salesStage)}
            </StatusBadge>
          ) : null}
        </div>
      </div>
    </li>
  );
}

function EmptyState({
  filtered,
  q,
  status,
  clearHref,
  canAdd,
  canBulk,
}: {
  filtered: boolean;
  q: string;
  status: string;
  clearHref: string;
  canAdd: boolean;
  canBulk: boolean;
}) {
  return (
    <div className="border-t border-studio-line-soft px-6 py-14 text-center">
      <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-studio-soft text-studio-subtle" aria-hidden>
        <Building2 className="h-5 w-5" />
      </span>
      <p className="mt-3 text-[1rem] font-semibold text-studio-ink">{filtered ? "No matching projects" : "No projects yet"}</p>
      <p className="mx-auto mt-1 max-w-sm text-small text-studio-muted">
        {filtered
          ? `Nothing ${status ? `${statusLabelOf(status).toLowerCase()} ` : ""}matches${q ? ` “${q}”` : ""}. Try another search or clear the filters.`
          : canAdd && canBulk
            ? "Create your first project, or import a spreadsheet below."
            : canAdd
              ? "Create your first project."
              : "No projects have been added yet."}
      </p>
      <div className="mt-4 flex justify-center gap-2">
        {filtered ? (
          <StudioLinkButton href={clearHref} variant="secondary">
            Clear filters
          </StudioLinkButton>
        ) : null}
        {canAdd ? (
          <StudioLinkButton href="/studio/precon/new">
            <Plus className="h-3.5 w-3.5" aria-hidden />
            New project
          </StudioLinkButton>
        ) : null}
      </div>
    </div>
  );
}
