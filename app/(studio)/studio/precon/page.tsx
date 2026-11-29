import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  StudioAlert,
  StudioEmpty,
  StudioPage,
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
  StudioListControls,
} from "@/components/studio/StudioListControls";
import { PreconBulkUpload } from "@/components/studio/PreconBulkUpload";
import { PreconStatusPill } from "@/components/studio/StudioPills";
import { StudioMetaTag, StudioRowMenu } from "@/components/studio/StudioRowMenu";
import { LinkButton } from "@/components/ui/Button";
import { Pagination } from "@/components/ui/Pagination";
import { salesStageLabel } from "@/lib/api/preconstruction";
import { listStudioPrecon, PRECON_STATUSES, type StudioPreconSummary } from "@/lib/api/studioAdmin";
import { requireStudioAccess } from "@/lib/auth/session";
import { preconPath } from "@/lib/seo/urls";
import { cn } from "@/lib/utils/cn";
import { formatPrice, formatRelativeTime } from "@/lib/utils/format";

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

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

function listHref(next: { q?: string; status?: string; sort?: string; page?: number }) {
  const query = new URLSearchParams();
  if (next.q) query.set("q", next.q);
  if (next.status) query.set("status", next.status);
  if (next.sort && next.sort !== "title") query.set("sort", next.sort);
  if (next.page && next.page > 1) query.set("page", String(next.page));
  const qs = query.toString();
  return qs ? `/studio/precon?${qs}` : "/studio/precon";
}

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
  const session = await requireStudioAccess();
  if (!session || !session.user.isStaff) notFound();

  const params = await searchParams;
  const q = first(params.q)?.trim().slice(0, 120) ?? "";
  const status = PRECON_STATUSES.find((s) => s.value === first(params.status))?.value ?? "";
  const sort = SORT_OPTIONS.find((option) => option.value === first(params.sort))?.value ?? "title";
  const page = Math.max(1, Number(first(params.page)) || 1);
  const statusLabel = PRECON_STATUSES.find((s) => s.value === status)?.label;

  let projects: StudioPreconSummary[] = [];
  let count = 0;
  let error: string | null = null;
  try {
    const result = await listStudioPrecon(session.token, { q, status, page, pageSize: PAGE_SIZE });
    projects = sortProjects(result.items, sort);
    count = result.count;
  } catch {
    error = "We couldn't load the projects. Refresh to try again.";
  }
  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));

  return (
    <StudioPage
      title="Pre-construction"
      description="Projects, photos, documents, and sales stage."
      toolbar={
        <LinkButton href="/studio/precon/new" size="sm">
          + New project
        </LinkButton>
      }
      filters={
        <StudioListControls
          pathname="/studio/precon"
          q={q}
          qPlaceholder="Name, address, developer, or ID"
          qAriaLabel="Search projects"
          status={status}
          statusLabel={statusLabel}
          statusOptions={PRECON_STATUSES.map((option) => ({ value: option.value, label: option.label }))}
          sort={sort}
          sortOptions={[...SORT_OPTIONS]}
          resultCount={error ? undefined : count}
          resultLabel="projects"
        />
      }
    >
      <PreconBulkUpload />

      {error ? (
        <StudioAlert>{error}</StudioAlert>
      ) : projects.length === 0 ? (
        <StudioEmpty
          title={q || status ? "No projects match" : "No projects yet"}
          action={
            !q && !status ? (
              <LinkButton href="/studio/precon/new" size="sm">
                Add your first project
              </LinkButton>
            ) : undefined
          }
        >
          {q || status
            ? "Try another status or clear the search."
            : "Create one manually, or expand Import from spreadsheet above."}
        </StudioEmpty>
      ) : (
        <>
          <div className={studioTableWrap}>
            <table className={cn(studioTable, "min-w-[52rem]")}>
              <thead>
                <tr>
                  <th scope="col" className={studioTh}>
                    Project
                  </th>
                  <th scope="col" className={studioTh}>
                    Status
                  </th>
                  <th scope="col" className={studioTh}>
                    Stage
                  </th>
                  <th scope="col" className={studioTh}>
                    Price
                  </th>
                  <th scope="col" className={studioTh}>
                    Published
                  </th>
                  <th scope="col" className={studioTh}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {projects.map((project) => (
                  <tr key={project.id} className={studioTr}>
                    <td className={studioTd}>
                      <div className="flex items-center gap-2.5">
                        {project.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={project.image}
                            alt=""
                            className="h-8 w-11 shrink-0 rounded-md object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <span className="h-8 w-11 shrink-0 rounded-md bg-[#f6f6f7]" aria-hidden="true" />
                        )}
                        <div className="min-w-0">
                          <Link href={`/studio/precon/${project.id}`} className="studio-cell-title hover:text-[#008060]">
                            {project.title}
                          </Link>
                          <p className="studio-cell-meta">
                            #{project.id}
                            {project.developer ? ` · ${project.developer}` : ""}
                            {project.assignmentCount ? ` · ${project.assignmentCount} assignments` : ""}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className={studioTd}>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <PreconStatusPill status={project.status} />
                        {project.isFeatured ? <StudioMetaTag>Featured</StudioMetaTag> : null}
                      </div>
                    </td>
                    <td className={cn(studioTd, "text-[#6d7175]")}>{salesStageLabel(project.salesStage) ?? "—"}</td>
                    <td className={cn(studioTd, "text-[#6d7175]")}>
                      {project.price ? formatPrice(project.price) : "—"}
                    </td>
                    <td className={cn(studioTd, "whitespace-nowrap text-[#6d7175]")}>
                      {formatRelativeTime(project.publishedAt)}
                    </td>
                    <td className={studioTd}>
                      <StudioRowMenu
                        label={`Actions for ${project.title}`}
                        actions={[
                          { type: "link", label: "Edit", href: `/studio/precon/${project.id}` },
                          ...(project.status === "publish"
                            ? [
                                {
                                  type: "link" as const,
                                  label: "View",
                                  href: preconPath(project.id, project.slug || project.title),
                                  external: true,
                                },
                              ]
                            : []),
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {totalPages > 1 ? (
            <Pagination
              page={page}
              totalPages={totalPages}
              buildHref={(next) => listHref({ q, status, sort, page: next })}
            />
          ) : null}
        </>
      )}
    </StudioPage>
  );
}
